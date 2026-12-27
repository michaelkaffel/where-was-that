import { INVITE_DAYS, inviteTokenSchema } from '@wwt/shared';

// The invite link this browser opened, kept while its holder signs in or
// signs up (DESIGN.md, Friends and sharing). In localStorage, not
// sessionStorage: the confirmation email's link opens a new tab. Accepting or
// turning down the invite forgets it, and it lapses with the link. It isn't a
// way to sign in: all it can do is make its holder friends with one person.

/** Where an invite link leads; its token comes after the `#`. */
export const INVITE_PATH = '/invite';

const KEY = 'wwt.pendingInvite';

const LIFETIME_MS = INVITE_DAYS * 24 * 60 * 60 * 1000;

type Pending = { token: string; at: number };

/** The token in an address's `#…`, or null. Browsers never send that part. */
export const tokenFromHash = (hash: string): string | null => {
    const parsed = inviteTokenSchema.safeParse(hash.replace(/^#/, ''));
    return parsed.success ? parsed.data : null;
};

/** Returns whether it was kept: storage can be blocked, which throws. */
export const rememberPendingInvite = (token: string): boolean => {
    try {
        const pending: Pending = { token, at: Date.now() };
        localStorage.setItem(KEY, JSON.stringify(pending));
        return true;
    } catch {
        return false;
    }
};

export const forgetPendingInvite = (): void => {
    try {
        localStorage.removeItem(KEY);
    } catch {
        // Nothing was kept.
    }
};

export const readPendingInvite = (): string | null => {
    try {
        const stored = localStorage.getItem(KEY);
        if (stored === null) return null;
        const { token, at } = JSON.parse(stored) as Partial<Pending>;
        if (typeof at !== 'number' || Date.now() - at > LIFETIME_MS) {
            return null;
        }
        return tokenFromHash(typeof token === 'string' ? token : '');
    } catch {
        // Unreadable: treated as nothing pending.
        return null;
    }
};

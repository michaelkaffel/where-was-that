// The new address of an email change this browser started, so that coming
// back from a link can say which step it was (DESIGN.md, Account settings).
// Both links return to the same address, so the URL alone can't tell.
//
// Kept in localStorage, not sessionStorage: a link clicked in a mail app
// opens a new tab, and sessionStorage belongs to one tab. It holds only the
// person's own new address, never anything that signs in (see
// Authentication). It lapses with the links, after 24 hours, so an abandoned
// change can't word a later notice. A link opened in another browser finds
// nothing here and gets the general notice.

const KEY = 'wwt.pendingEmail';

/** The links work for 24 hours; after that, the change is abandoned. */
const LIFETIME_MS = 24 * 60 * 60 * 1000;

type Pending = { email: string; at: number };

/** Storage can be blocked (some private modes), which throws: then nothing is kept. */
export const rememberPendingEmail = (email: string): void => {
    try {
        const pending: Pending = { email, at: Date.now() };
        localStorage.setItem(KEY, JSON.stringify(pending));
    } catch {
        // Without storage, the return shows the general notice.
    }
};

export const forgetPendingEmail = (): void => {
    try {
        localStorage.removeItem(KEY);
    } catch {
        // Nothing was kept.
    }
};

/** The pending address, or null when there's none, it lapsed, or it's unreadable. */
export const readPendingEmail = (): string | null => {
    try {
        const stored = localStorage.getItem(KEY);
        if (stored === null) return null;
        const { email, at } = JSON.parse(stored) as Partial<Pending>;
        if (
            typeof email === 'string' &&
            typeof at === 'number' &&
            Date.now() - at < LIFETIME_MS
        ) {
            return email;
        }
    } catch {
        // Unreadable: treated as nothing pending.
    }
    forgetPendingEmail();
    return null;
};

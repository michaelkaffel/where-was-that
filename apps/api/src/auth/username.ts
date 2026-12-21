import { usernameSchema } from '@wwt/shared';
import { inArray } from 'drizzle-orm';
import type { Db } from '../db';
import { users } from '../db/schema';

// Usernames for accounts that sign up without choosing one, as Google
// sign-ups do (DESIGN.md, Authentication). The email sign-up form asks for a
// username; either way it can be changed in settings at any time.

/** Room for a numeric suffix within usernameSchema's 30 characters. */
const MAX_BASE_LENGTH = 24;

/** Used when an email's local part leaves too little to work with. */
const FALLBACK_BASE = 'user';

/**
 * The base of a generated username: the email's local part, lowercased, with
 * anything usernames don't allow removed, as is a `+tag`. `Sam.K+trips@x.com`
 * gives `sam.k`.
 */
export const usernameBase = (email: string): string => {
    const [local = ''] = email.split('@');
    const [untagged = ''] = local.split('+');
    const base = untagged
        .toLowerCase()
        .replace(/[^a-z0-9_.]/g, '')
        .slice(0, MAX_BASE_LENGTH);
    return usernameSchema.safeParse(base).success ? base : FALLBACK_BASE;
};

/**
 * Usernames to try, in order: the base, then the base with 2 to 20 appended.
 * Past those, a random six-digit suffix.
 */
export const usernameCandidates = (base: string): string[] => [
    base,
    ...Array.from({ length: 19 }, (_, i) => `${base}${i + 2}`),
];

const randomSuffix = (): string => {
    const [value = 0] = crypto.getRandomValues(new Uint32Array(1));
    return String(value % 1_000_000).padStart(6, '0');
};

/**
 * A free username made from an email address, found with one query. Two
 * sign-ups racing for the same name are caught by the unique index, and the
 * second fails rather than sharing it.
 */
export const generateUsername = async (
    db: Db,
    email: string,
): Promise<string> => {
    const base = usernameBase(email);
    const candidates = usernameCandidates(base);
    const taken = new Set(
        (
            await db
                .select({ username: users.username })
                .from(users)
                .where(inArray(users.username, candidates))
        ).map((row) => row.username),
    );
    return (
        candidates.find((candidate) => !taken.has(candidate)) ??
        `${base}${randomSuffix()}`
    );
};

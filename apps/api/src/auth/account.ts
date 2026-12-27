import { displayNameSchema } from '@wwt/shared';
import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import type { Db } from '../db';
import { users } from '../db/schema';

// Rules for the account settings that Better Auth's endpoints carry out
// (DESIGN.md, Account settings): display names, and who may delete their
// account.

/** The longest display name, from the shared contract. */
const MAX_DISPLAY_NAME = 50;

/**
 * A display name for a new account. Google's name can be longer than ours,
 * or missing, and a Google sign-up shouldn't fail for it, so new accounts get
 * theirs trimmed and shortened, or the email's local part when empty. The
 * sign-up form checks the name itself, so people never see this happen.
 */
export const newDisplayName = (name: unknown, email: string): string => {
    const trimmed = typeof name === 'string' ? name.trim() : '';
    const fallback = email.split('@')[0] ?? email;
    return (trimmed || fallback).slice(0, MAX_DISPLAY_NAME).trim() || 'User';
};

/**
 * A display name changed in settings: checked against the shared schema and
 * refused with 400 when it doesn't pass, rather than quietly shortened.
 */
export const checkedDisplayName = (name: unknown): string => {
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) {
        throw APIError.from('BAD_REQUEST', {
            code: 'INVALID_DISPLAY_NAME',
            message: `Use 1 to ${MAX_DISPLAY_NAME} characters for your name`,
        });
    }
    return parsed.data;
};

/**
 * Better Auth's `beforeDelete`: system accounts (the welcome friend) can't
 * delete themselves, and the admin panel can't remove one either.
 */
export const refuseSystemAccount = async (
    db: Db,
    userId: string,
): Promise<void> => {
    const [user] = await db
        .select({ isSystem: users.isSystem })
        .from(users)
        .where(eq(users.id, userId));
    if (user?.isSystem === true) {
        throw APIError.from('FORBIDDEN', {
            code: 'SYSTEM_ACCOUNT',
            message: "A system account can't be deleted here",
        });
    }
};

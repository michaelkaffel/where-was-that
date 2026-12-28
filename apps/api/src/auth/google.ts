import { and, eq } from 'drizzle-orm';
import type { Db } from '../db';
import { accounts, sessions, users } from '../db/schema';
import {
    type GoogleProfile,
    keepDemoWithGoogle,
    refuseOtherAccount,
} from './keep-demo';
import { generateUsername } from './username';

// Google sign-in rules (DESIGN.md, Authentication, Google login).

/** Google's settings, when this Worker has an OAuth client. */
export const googleProvider = (env: Env, db: Db) => {
    const clientId = env.GOOGLE_CLIENT_ID;
    const clientSecret = env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) return {};
    return {
        google: {
            clientId,
            clientSecret,
            // Better Auth asks for openid, email and profile only: the
            // identity, and no Google API on the user's behalf.
            //
            // Always show the account chooser, so a shared computer's Google
            // account isn't used without asking.
            prompt: 'select_account' as const,
            // Not for the profile, which is used as it is: this is the one
            // moment between Google's answer and the search for an account.
            mapProfileToUser: async (profile: GoogleProfile) => {
                await keepDemoWithGoogle(env, db, profile);
                return {};
            },
        },
    };
};

type Identity = {
    id?: unknown;
    email?: unknown;
    name?: unknown;
    emailVerified?: unknown;
};

/**
 * A Google sign-in for an email whose account here was never verified. That
 * account could be anyone's (an email sign-up proves nothing until the link
 * is clicked), and it would otherwise block the address's real owner from
 * signing in with Google. Google has verified the address, so the account
 * becomes theirs: the unverified password is deleted, and the name and
 * username chosen at sign-up are replaced. Better Auth then links Google and
 * marks the email verified.
 */
export const claimUnverifiedAccount = async (
    db: Db,
    { id, email, name }: Identity,
): Promise<void> => {
    if (typeof id !== 'string' || typeof email !== 'string') return;
    const [user] = await db
        .select({ emailVerified: users.emailVerified })
        .from(users)
        .where(eq(users.id, id));
    if (user === undefined || user.emailVerified) return;

    await db.batch([
        db
            .delete(accounts)
            .where(
                and(
                    eq(accounts.userId, id),
                    eq(accounts.providerId, 'credential'),
                ),
            ),
        db.delete(sessions).where(eq(sessions.userId, id)),
        db
            .update(users)
            .set({
                displayName: typeof name === 'string' && name ? name : email,
                username: await generateUsername(db, email),
            })
            .where(eq(users.id, id)),
    ]);
};

type Source = { action: string; method?: string };

/**
 * Better Auth's gate for identities (`user.validateUserInfo`): a Google
 * sign-in must carry an email Google has verified, and one that links to an
 * unverified account claims it (see claimUnverifiedAccount). One meant to keep
 * a demo may only reach that demo.
 */
export const checkGoogleIdentity = async (
    db: Db,
    user: Identity,
    source: Source,
): Promise<{ error: string } | undefined> => {
    if (source.method !== 'oauth') return undefined;
    if (user.emailVerified !== true) return { error: 'email_not_verified' };
    const refusal = await refuseOtherAccount(user.id, source.action);
    if (refusal !== undefined) return refusal;
    if (source.action === 'link-account') {
        await claimUnverifiedAccount(db, user);
    }
    return undefined;
};

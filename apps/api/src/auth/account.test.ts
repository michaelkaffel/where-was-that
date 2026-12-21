import { newId } from '@wwt/shared';
import { and, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
    authClient,
    db,
    PASSWORD,
    sessionCookie,
    userByEmail,
} from '../../test/auth-client';
import { accounts, categories, sessions, users } from '../db/schema';
import { newDisplayName } from './account';

// The account settings that Better Auth's endpoints carry out (DESIGN.md,
// Account settings): profile edits, changing the email and the password,
// unlinking Google, and deleting the account. Linking Google is tested with
// the other Google round trips, in google.test.ts.

const { call, freshEmail, emailsTo, linkTo, open, signUpVerified } = authClient(
    { ipPrefix: '192.0.2', emailPrefix: 'settler' },
);

/** A verified, signed-in user: their row and session cookie. */
const signedIn = async (fields: Record<string, unknown> = {}) => {
    const email = freshEmail();
    const cookie = sessionCookie(await signUpVerified({ email, ...fields }));
    const user = await userByEmail(email);
    if (user === undefined) throw new Error('No user after sign-up');
    return { email, cookie, user };
};

/** Makes every session of a user look as if it began `minutes` ago. */
const ageSessions = (userId: string, minutes: number) =>
    db
        .update(sessions)
        .set({
            createdAt: new Date(Date.now() - minutes * 60_000).toISOString(),
        })
        .where(eq(sessions.userId, userId));

/**
 * A Google link on an account, as a Google sign-in would leave it. Returns
 * the row's id, which is what the settings page sends to unlink it (from
 * list-accounts), not Google's own account id.
 */
const linkGoogle = async (userId: string) => {
    const id = newId();
    await db.insert(accounts).values({
        id,
        userId,
        providerId: 'google',
        accountId: `google-${newId()}`,
    });
    return id;
};

const providersOf = async (userId: string) =>
    (
        await db
            .select({ providerId: accounts.providerId })
            .from(accounts)
            .where(eq(accounts.userId, userId))
    )
        .map((account) => account.providerId)
        .sort();

const isSignedIn = async (cookie: string) =>
    (await (await call('/get-session', { cookie })).json()) !== null;

describe('profile', () => {
    it('changes the display name, trimmed', async () => {
        const { email, cookie } = await signedIn();
        const res = await call('/update-user', {
            body: { name: '  Sam on the Trail  ' },
            cookie,
        });
        expect(res.status).toBe(200);
        expect((await userByEmail(email))?.displayName).toBe(
            'Sam on the Trail',
        );
    });

    it.each([
        ['empty', '   '],
        ['too long', 'a'.repeat(51)],
    ])('refuses a display name %s', async (_case, name) => {
        const { email, cookie, user } = await signedIn();
        const res = await call('/update-user', { body: { name }, cookie });
        expect(res.status).toBe(400);
        expect((await userByEmail(email))?.displayName).toBe(user.displayName);
    });

    it('changes the username, and frees the old one at once', async () => {
        const { email, cookie } = await signedIn({ username: 'first_name' });
        const res = await call('/update-user', {
            body: { username: 'Second.Name' },
            cookie,
        });
        expect(res.status).toBe(200);
        expect((await userByEmail(email))?.username).toBe('second.name');

        const other = freshEmail();
        await signUpVerified({ email: other, username: 'first_name' });
        expect((await userByEmail(other))?.username).toBe('first_name');
    });

    it('refuses a username that is taken, whatever its case', async () => {
        await signedIn({ username: 'taken_name' });
        const { email, cookie, user } = await signedIn();
        const res = await call('/update-user', {
            body: { username: 'Taken_Name' },
            cookie,
        });
        expect(res.status).toBe(400);
        expect((await userByEmail(email))?.username).toBe(user.username);
    });

    it("can't change the email directly", async () => {
        const { email, cookie } = await signedIn();
        const res = await call('/update-user', {
            body: { email: freshEmail() },
            cookie,
        });
        expect(res.status).toBe(400);
        expect(await userByEmail(email)).toBeDefined();
    });

    it('needs a session', async () => {
        const res = await call('/update-user', { body: { name: 'Nobody' } });
        expect(res.status).toBe(401);
    });

    // Google's name can be anything; a Google sign-up mustn't fail for it.
    it.each([
        ['trimmed', '  Pat Hiker  ', 'Pat Hiker'],
        ['shortened', 'P'.repeat(60), 'P'.repeat(50)],
        ['made from the email when empty', ' ', 'pat.hiker'],
        ['made from the email when missing', undefined, 'pat.hiker'],
    ])('gives a new account a display name %s', (_case, name, expected) => {
        expect(newDisplayName(name, 'pat.hiker@gmail.com')).toBe(expected);
    });
});

describe('changing the email', () => {
    const changeEmail = (cookie: string, newEmail: string) =>
        call('/change-email', {
            body: { newEmail, callbackURL: '/settings' },
            cookie,
        });

    it('needs the current address to approve, then the new one to confirm', async () => {
        const { email, cookie, user } = await signedIn();
        const newEmail = freshEmail();

        const res = await changeEmail(cookie, newEmail);
        expect(res.status).toBe(200);
        expect(emailsTo(newEmail)).toEqual([]);
        expect(emailsTo(email).at(-1)?.subject).toBe(
            'Approve the new email for your Where Was That account',
        );
        expect(emailsTo(email).at(-1)?.text).toContain(newEmail);
        expect((await userByEmail(email))?.id).toBe(user.id);

        // Approving sends a link to the new address; the email stays as it
        // was until that link is opened.
        const approved = await open(linkTo(email));
        expect(approved.status).toBe(302);
        expect(approved.headers.get('location')).toBe('/settings');
        expect(emailsTo(newEmail).at(-1)?.subject).toBe(
            'Confirm your new email for Where Was That',
        );
        expect((await userByEmail(email))?.id).toBe(user.id);

        const confirmed = await open(linkTo(newEmail));
        expect(confirmed.status).toBe(302);
        expect(confirmed.headers.get('location')).toBe('/settings');
        expect(await userByEmail(email)).toBeUndefined();
        expect(await userByEmail(newEmail)).toMatchObject({
            id: user.id,
            emailVerified: true,
        });

        // The password works with the new email.
        const signIn = await call('/sign-in/email', {
            body: { email: newEmail, password: PASSWORD },
        });
        expect(signIn.status).toBe(200);
    });

    it('answers the same for an address that has an account, and sends nothing', async () => {
        const { email: taken } = await signedIn();
        const { email, cookie, user } = await signedIn();

        const res = await changeEmail(cookie, taken);
        const fresh = await changeEmail(cookie, freshEmail());
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual(await fresh.json());
        // The approval went out for the fresh address only.
        expect(emailsTo(email)).toHaveLength(2); // sign-up, then one approval
        expect(emailsTo(taken)).toHaveLength(1); // its own sign-up only
        expect((await userByEmail(email))?.id).toBe(user.id);
    });

    it("refuses another user's approval link", async () => {
        const { email, cookie } = await signedIn();
        const other = await signedIn();
        const newEmail = freshEmail();
        await changeEmail(cookie, newEmail);

        const res = await open(linkTo(email), other.cookie);
        expect(res.status).toBe(302);
        expect(res.headers.get('location')).toMatch(/\/settings\?error=/);
        expect(emailsTo(newEmail)).toEqual([]);
        expect(await userByEmail(email)).toBeDefined();
    });

    it('needs a session', async () => {
        const res = await call('/change-email', {
            body: { newEmail: freshEmail() },
        });
        expect(res.status).toBe(401);
    });

    it('refuses a return address on another site', async () => {
        const { email, cookie } = await signedIn();
        const res = await call('/change-email', {
            body: {
                newEmail: freshEmail(),
                callbackURL: 'https://evil.example/settings',
            },
            cookie,
        });
        expect(res.status).toBe(403);
        expect(emailsTo(email)).toHaveLength(1); // its sign-up only
    });
});

describe('changing the password', () => {
    const newPassword = 'a brand new passphrase';

    it('needs the current password, and signs out other devices', async () => {
        const { email, cookie } = await signedIn();
        const other = sessionCookie(
            await call('/sign-in/email', {
                body: { email, password: PASSWORD },
            }),
        );

        const res = await call('/change-password', {
            body: {
                currentPassword: PASSWORD,
                newPassword,
                revokeOtherSessions: true,
            },
            cookie,
        });
        expect(res.status).toBe(200);
        expect(await isSignedIn(other)).toBe(false);
        // This device gets a new session.
        expect(await isSignedIn(sessionCookie(res))).toBe(true);

        const withNew = await call('/sign-in/email', {
            body: { email, password: newPassword },
        });
        expect(withNew.status).toBe(200);
    });

    it('refuses a wrong current password', async () => {
        const { email, cookie } = await signedIn();
        const res = await call('/change-password', {
            body: { currentPassword: 'not my password', newPassword },
            cookie,
        });
        expect(res.status).toBe(400);
        const withOld = await call('/sign-in/email', {
            body: { email, password: PASSWORD },
        });
        expect(withOld.status).toBe(200);
    });

    it('is refused on an account without a password', async () => {
        const { cookie, user } = await signedIn();
        await linkGoogle(user.id);
        await db
            .delete(accounts)
            .where(
                and(
                    eq(accounts.userId, user.id),
                    eq(accounts.providerId, 'credential'),
                ),
            );
        const res = await call('/change-password', {
            body: { currentPassword: PASSWORD, newPassword },
            cookie,
        });
        expect(res.status).toBe(400);
        expect(await providersOf(user.id)).toEqual(['google']);
    });
});

describe('unlinking Google', () => {
    const unlink = (cookie: string, accountId: string) =>
        call('/unlink-account', { body: { accountId }, cookie });

    it('works after a recent sign-in, and the password still does', async () => {
        const { email, cookie, user } = await signedIn();
        const link = await linkGoogle(user.id);
        const res = await unlink(cookie, link);
        expect(res.status).toBe(200);
        expect(await providersOf(user.id)).toEqual(['credential']);
        const withPassword = await call('/sign-in/email', {
            body: { email, password: PASSWORD },
        });
        expect(withPassword.status).toBe(200);
    });

    it('needs a sign-in within the last 5 minutes', async () => {
        const { cookie, user } = await signedIn();
        const link = await linkGoogle(user.id);
        await ageSessions(user.id, 6);
        const res = await unlink(cookie, link);
        expect(res.status).toBe(403);
        expect(await providersOf(user.id)).toEqual(['credential', 'google']);
    });

    it("won't remove the last way to sign in", async () => {
        const { cookie, user } = await signedIn();
        const link = await linkGoogle(user.id);
        await db
            .delete(accounts)
            .where(
                and(
                    eq(accounts.userId, user.id),
                    eq(accounts.providerId, 'credential'),
                ),
            );
        const res = await unlink(cookie, link);
        expect(res.status).toBe(400);
        expect(await providersOf(user.id)).toEqual(['google']);
    });

    it("can't unlink another user's Google account", async () => {
        const owner = await signedIn();
        const link = await linkGoogle(owner.user.id);
        // The other user has two ways to sign in, so the refusal below is
        // about whose account it is, not about keeping the last one.
        const other = await signedIn();
        await linkGoogle(other.user.id);

        const res = await unlink(other.cookie, link);
        expect(res.status).toBe(400);
        expect(await providersOf(owner.user.id)).toEqual([
            'credential',
            'google',
        ]);
    });
});

describe('deleting the account', () => {
    const deleteUser = (cookie: string | undefined, body: object = {}) =>
        call('/delete-user', { body, cookie });

    const exists = async (userId: string) =>
        (await db.select().from(users).where(eq(users.id, userId))).length > 0;

    it('deletes the user and everything they own, with the password', async () => {
        const { cookie, user } = await signedIn();
        await ageSessions(user.id, 60);
        await db.insert(categories).values({
            id: newId(),
            ownerId: user.id,
            name: 'Campsites',
        });

        const res = await deleteUser(cookie, { password: PASSWORD });
        expect(res.status).toBe(200);
        expect(await exists(user.id)).toBe(false);
        expect(
            await db
                .select()
                .from(categories)
                .where(eq(categories.ownerId, user.id)),
        ).toEqual([]);
        expect(await providersOf(user.id)).toEqual([]);
        expect(await isSignedIn(cookie)).toBe(false);
    });

    it('refuses a wrong password', async () => {
        const { cookie, user } = await signedIn();
        const res = await deleteUser(cookie, { password: 'not my password' });
        expect(res.status).toBe(400);
        expect(await exists(user.id)).toBe(true);
    });

    it('works without the password right after a sign-in', async () => {
        const { cookie, user } = await signedIn();
        const res = await deleteUser(cookie);
        expect(res.status).toBe(200);
        expect(await exists(user.id)).toBe(false);
    });

    it('needs the password, or a sign-in within the last 5 minutes', async () => {
        const { cookie, user } = await signedIn();
        await ageSessions(user.id, 6);
        const res = await deleteUser(cookie);
        expect(res.status).toBe(400);
        expect(await exists(user.id)).toBe(true);
    });

    it('deletes only the signed-in user, whatever the body names', async () => {
        const owner = await signedIn();
        const other = await signedIn();
        const res = await deleteUser(other.cookie, {
            password: PASSWORD,
            userId: owner.user.id,
            email: owner.email,
        });
        expect(res.status).toBe(200);
        expect(await exists(other.user.id)).toBe(false);
        expect(await exists(owner.user.id)).toBe(true);
        expect(await isSignedIn(owner.cookie)).toBe(true);
    });

    it("refuses a system account (an admin's job)", async () => {
        const { cookie, user } = await signedIn();
        await db
            .update(users)
            .set({ isSystem: true })
            .where(eq(users.id, user.id));
        const res = await deleteUser(cookie, { password: PASSWORD });
        expect(res.status).toBe(403);
        expect(await exists(user.id)).toBe(true);
    });

    it('needs a session', async () => {
        const res = await deleteUser(undefined, { password: PASSWORD });
        expect(res.status).toBe(401);
    });
});

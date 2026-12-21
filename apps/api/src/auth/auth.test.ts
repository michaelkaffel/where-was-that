import { idSchema } from '@wwt/shared';
import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { desc } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDb } from '../db';
import { accounts, sessions, users, verifications } from '../db/schema';
import app from '../index';

const db = createDb(env.DB);

const LOCAL = 'http://localhost';
const PASSWORD = 'correct horse battery staple';

let requests = 0;
/**
 * A different caller address for every request, so these tests stay under
 * the per-caller rate limit; rate-limit.test.ts tests the limits themselves.
 */
const nextIp = () => `198.51.100.${++requests % 250}`;

/** A request as the app's own page sends it (see the same-origin check). */
const call = (
    path: string,
    {
        body,
        cookie,
        origin = LOCAL,
    }: { body?: unknown; cookie?: string; origin?: string } = {},
) =>
    app.request(
        `${origin}/api/auth${path}`,
        {
            method: body === undefined ? 'GET' : 'POST',
            body: body === undefined ? undefined : JSON.stringify(body),
            headers: {
                origin,
                'sec-fetch-site': 'same-origin',
                'content-type': 'application/json',
                'cf-connecting-ip': nextIp(),
                ...(cookie === undefined ? {} : { cookie }),
            },
        },
        env,
    );

let counter = 0;
/** A fresh email per test, since the test database lasts for the file. */
const freshEmail = () => `walker${++counter}@example.com`;

const signUp = (fields: Record<string, unknown>, origin?: string) =>
    call('/sign-up/email', {
        body: { name: 'Sam Walker', password: PASSWORD, ...fields },
        origin,
    });

type SentEmail = { to: string; subject: string; text: string };

/**
 * Email is written to the log in tests (EMAIL_DELIVERY is `log`), so the
 * mailbox is what console.info received.
 */
let mailbox: SentEmail[] = [];
beforeEach(() => {
    mailbox = [];
    vi.spyOn(console, 'info').mockImplementation(
        (_label: unknown, email: unknown) => {
            mailbox.push(email as SentEmail);
        },
    );
});
afterEach(() => {
    vi.restoreAllMocks();
});

const emailsTo = (to: string) => mailbox.filter((email) => email.to === to);

/** The link in the latest email to `to`: the last line of its text. */
const linkTo = (to: string): URL => {
    const latest = emailsTo(to).at(-1);
    expect(latest).toBeDefined();
    return new URL(latest?.text.split('\n').at(-1) ?? '');
};

/** Opens a link from an email, as a browser would: a GET, no redirects followed. */
const open = (link: URL) =>
    app.request(link.href, { headers: { 'cf-connecting-ip': nextIp() } }, env);

/** Signs up and follows the verification link, which signs the user in. */
const signUpVerified = async (
    fields: Record<string, unknown> & { email: string },
    origin?: string,
) => {
    expect((await signUp(fields, origin)).status).toBe(200);
    return open(linkTo(fields.email.toLowerCase()));
};

/** The `name=value` pair of a Set-Cookie header, for sending it back. */
const sessionCookie = (res: Response): string => {
    const header = res.headers
        .getSetCookie()
        .find((cookie) => cookie.includes('.session_token='));
    expect(header).toBeDefined();
    return (header ?? '').split(';')[0] ?? '';
};

const userByEmail = async (email: string) => {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
};

describe('sign-up with email and password', () => {
    it('creates the user and a hashed password, but no session', async () => {
        const email = freshEmail();
        const res = await signUp({ email, username: 'Sam_Walker' });
        expect(res.status).toBe(200);
        expect(res.headers.getSetCookie()).toEqual([]);

        const user = await userByEmail(email);
        expect(user).toMatchObject({
            displayName: 'Sam Walker',
            username: 'sam_walker',
            plan: 'free',
            isAdmin: false,
            isDemo: false,
            isSystem: false,
            emailVerified: false,
            avatarKey: null,
        });
        expect(idSchema.safeParse(user?.id).success).toBe(true);

        const [account] = await db
            .select()
            .from(accounts)
            .where(eq(accounts.userId, user?.id ?? ''));
        expect(account?.providerId).toBe('credential');
        expect(account?.password).toMatch(/^pbkdf2-sha256\$600000\$/);
        expect(account?.password).not.toContain(PASSWORD);
        expect(idSchema.safeParse(account?.id).success).toBe(true);

        const rows = await db
            .select()
            .from(sessions)
            .where(eq(sessions.userId, user?.id ?? ''));
        expect(rows).toEqual([]);
    });

    it('emails a link that verifies the address and signs the user in', async () => {
        const email = freshEmail();
        await signUp({ email });
        expect(emailsTo(email)).toHaveLength(1);
        expect(emailsTo(email)[0]?.subject).toBe(
            'Confirm your email for Where Was That',
        );
        const link = linkTo(email);
        expect(link.origin).toBe(LOCAL);
        expect(link.pathname).toBe('/api/auth/verify-email');

        const res = await open(link);
        expect(res.status).toBe(302);
        expect(res.headers.get('location')).toBe('/');
        const user = await userByEmail(email);
        expect(user?.emailVerified).toBe(true);

        const [session] = await db
            .select()
            .from(sessions)
            .where(eq(sessions.userId, user?.id ?? ''));
        expect(idSchema.safeParse(session?.id).success).toBe(true);
        // ISO 8601 text, as every other moment in D1.
        expect(session?.expiresAt).toMatch(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
        );
        const me = await call('/get-session', { cookie: sessionCookie(res) });
        expect((await me.json<{ user: { email: string } }>()).user.email).toBe(
            email,
        );
    });

    it('stores the email lowercased', async () => {
        const email = freshEmail();
        const res = await signUp({ email: email.toUpperCase() });
        expect(res.status).toBe(200);
        expect(await userByEmail(email)).toBeDefined();
    });

    it('answers the same whether or not the email has an account', async () => {
        const taken = freshEmail();
        await signUp({ email: taken });
        const again = await signUp({ email: taken, name: 'Someone Else' });
        const fresh = await signUp({ email: freshEmail() });

        expect(again.status).toBe(200);
        expect(fresh.status).toBe(200);
        expect(await again.json()).toEqual({ status: 'check_email' });
        expect(await fresh.json()).toEqual({ status: 'check_email' });
        expect(again.headers.getSetCookie()).toEqual([]);
        // Nothing changed for the real account, and no email went to it.
        expect((await userByEmail(taken))?.displayName).toBe('Sam Walker');
        expect(emailsTo(taken)).toHaveLength(1);
    });

    it('sets an httpOnly, SameSite=Lax session cookie on plain http', async () => {
        const res = await signUpVerified({ email: freshEmail() });
        const header = res.headers
            .getSetCookie()
            .find((cookie) => cookie.startsWith('wwt.session_token='));
        expect(header).toBeDefined();
        expect(header).toMatch(/; HttpOnly/i);
        expect(header).toMatch(/; SameSite=Lax/i);
        expect(header).toMatch(/; Path=\//i);
        // 30 days, renewed while in use.
        expect(header).toMatch(/; Max-Age=2592000/i);
    });

    it('uses a __Host- cookie on https', async () => {
        const origin = 'https://beta.example.com';
        const email = freshEmail();
        await signUp({ email }, origin);
        const link = linkTo(email);
        expect(link.origin).toBe(origin);
        const res = await open(link);
        const cookies = res.headers.getSetCookie();
        expect(cookies.length).toBeGreaterThan(0);
        for (const cookie of cookies) {
            expect(cookie).toMatch(/^__Host-wwt\./);
            expect(cookie).toMatch(/; Secure/i);
            expect(cookie).toMatch(/; Path=\//i);
            expect(cookie).not.toMatch(/; Domain=/i);
        }
    });

    it('makes a username from the email when none is given', async () => {
        await signUp({ email: 'trail.runner+wwt@example.com' });
        await signUp({ email: 'Trail.Runner@example.org' });
        expect(
            (await userByEmail('trail.runner+wwt@example.com'))?.username,
        ).toBe('trail.runner');
        expect((await userByEmail('trail.runner@example.org'))?.username).toBe(
            'trail.runner2',
        );
    });

    it('refuses a username that is taken, whatever its case', async () => {
        expect(
            (await signUp({ email: freshEmail(), username: 'ridge' })).status,
        ).toBe(200);
        const res = await signUp({ email: freshEmail(), username: 'Ridge' });
        expect(res.status).toBe(400);
    });

    it.each([
        ['too short', 'ab'],
        ['too long', 'a'.repeat(31)],
        ['with a space', 'sam walker'],
        ['with a symbol', 'sam!'],
    ])('refuses a username %s', async (_case, username) => {
        const res = await signUp({ email: freshEmail(), username });
        expect(res.status).toBe(400);
    });

    it('refuses a password shorter than 8 characters', async () => {
        const res = await signUp({ email: freshEmail(), password: 'short' });
        expect(res.status).toBe(400);
    });
});

describe('fields only the app sets', () => {
    const elevated = {
        plan: 'paid',
        isAdmin: true,
        isDemo: true,
        demoExpiresAt: '2099-01-01T00:00:00.000Z',
        isSystem: true,
        avatarKey: 'someone-elses/avatar.webp',
        emailVerified: true,
    };

    /** What every new account starts with. */
    const defaults = {
        plan: 'free',
        isAdmin: false,
        isDemo: false,
        demoExpiresAt: null,
        isSystem: false,
        avatarKey: null,
        emailVerified: false,
    };

    // At sign-up, Better Auth replaces a field that has a default with the
    // default, and refuses the sign-up when a field without one is sent.
    // Either way no account starts with more than any other.
    it.each([
        'plan',
        'isAdmin',
        'isDemo',
        'isSystem',
        'emailVerified',
    ] as const)(
        "can't be set at sign-up: %s (the default is kept)",
        async (field) => {
            const email = freshEmail();
            const res = await signUp({ email, [field]: elevated[field] });
            expect(res.status).toBe(200);
            expect(await userByEmail(email)).toMatchObject(defaults);
        },
    );

    it.each(['demoExpiresAt', 'avatarKey'] as const)(
        "can't be set at sign-up: %s (the sign-up is refused)",
        async (field) => {
            const email = freshEmail();
            const res = await signUp({ email, [field]: elevated[field] });
            expect(res.status).toBe(400);
            expect(await userByEmail(email)).toBeUndefined();
        },
    );

    it.each(Object.entries(elevated))(
        "can't be set through update-user: %s",
        async (field, value) => {
            const email = freshEmail();
            const cookie = sessionCookie(await signUpVerified({ email }));
            const before = await userByEmail(email);

            const res = await call('/update-user', {
                body: { [field]: value },
                cookie,
            });
            expect(res.status).toBe(400);
            expect(await userByEmail(email)).toEqual(before);
        },
    );
});

describe('sessions', () => {
    it('signs in, reads the session and signs out', async () => {
        const email = freshEmail();
        await signUpVerified({ email, username: 'switchback' });

        const signIn = await call('/sign-in/email', {
            body: { email, password: PASSWORD },
        });
        expect(signIn.status).toBe(200);
        const cookie = sessionCookie(signIn);

        const session = await call('/get-session', { cookie });
        expect(session.status).toBe(200);
        const body = await session.json<{ user: Record<string, unknown> }>();
        expect(body.user).toMatchObject({
            email,
            name: 'Sam Walker',
            username: 'switchback',
            plan: 'free',
        });

        expect((await call('/sign-out', { body: {}, cookie })).status).toBe(
            200,
        );
        const after = await call('/get-session', { cookie });
        expect(await after.json()).toBeNull();
    });

    it('refuses an unverified account, and sends a fresh link', async () => {
        const email = freshEmail();
        await signUp({ email });
        const res = await call('/sign-in/email', {
            body: { email, password: PASSWORD },
        });
        expect(res.status).toBe(403);
        expect(res.headers.getSetCookie()).toEqual([]);
        expect(emailsTo(email)).toHaveLength(2);
        expect((await open(linkTo(email))).status).toBe(302);
        expect((await userByEmail(email))?.emailVerified).toBe(true);
    });

    it('answers a wrong password and an unknown email the same way', async () => {
        const email = freshEmail();
        await signUpVerified({ email });

        const wrong = await call('/sign-in/email', {
            body: { email, password: 'not the password' },
        });
        const unknown = await call('/sign-in/email', {
            body: { email: freshEmail(), password: PASSWORD },
        });
        expect(wrong.status).toBe(401);
        expect(unknown.status).toBe(401);
        expect(await wrong.json()).toEqual(await unknown.json());
        expect(wrong.headers.getSetCookie()).toEqual([]);
    });

    it('refuses a sign-in from another site', async () => {
        const email = freshEmail();
        await signUp({ email });
        const res = await app.request(
            `${LOCAL}/api/auth/sign-in/email`,
            {
                method: 'POST',
                body: JSON.stringify({ email, password: PASSWORD }),
                headers: {
                    origin: 'https://evil.example',
                    'sec-fetch-site': 'cross-site',
                    'content-type': 'application/json',
                },
            },
            env,
        );
        expect(res.status).toBe(403);
    });

    // Better Auth's JSON responses include the session token, which page
    // scripts can read. Without the cookie's signature it signs nobody in,
    // so a script can't carry a session off (no bearer plugin).
    it('refuses the bare session token without its signature', async () => {
        const email = freshEmail();
        const cookie = sessionCookie(await signUpVerified({ email }));
        const [name = '', value = ''] = cookie.split('=');
        const token = decodeURIComponent(value).split('.')[0] ?? '';
        expect(token).not.toBe('');

        const bare = await call('/get-session', { cookie: `${name}=${token}` });
        expect(await bare.json()).toBeNull();
        const bearer = await app.request(
            `${LOCAL}/api/auth/get-session`,
            { headers: { authorization: `Bearer ${token}` } },
            env,
        );
        expect(await bearer.json()).toBeNull();
    });

    it('ends when the user is deleted', async () => {
        const email = freshEmail();
        const cookie = sessionCookie(await signUpVerified({ email }));
        await db.delete(users).where(eq(users.email, email));
        const res = await call('/get-session', { cookie });
        expect(await res.json()).toBeNull();
    });
});

describe('password reset', () => {
    const requestReset = (email: string) =>
        call('/request-password-reset', {
            body: { email, redirectTo: '/reset-password' },
        });

    it('answers the same whether or not the email has an account', async () => {
        const email = freshEmail();
        await signUpVerified({ email });
        const known = await requestReset(email);
        const unknownEmail = freshEmail();
        const unknown = await requestReset(unknownEmail);

        expect(known.status).toBe(200);
        expect(unknown.status).toBe(200);
        expect(await known.json()).toEqual(await unknown.json());
        expect(emailsTo(email).at(-1)?.subject).toBe(
            'Reset your Where Was That password',
        );
        expect(emailsTo(unknownEmail)).toEqual([]);
    });

    it('stores the token hashed, for 30 minutes', async () => {
        const email = freshEmail();
        await signUpVerified({ email });
        const before = Date.now();
        await requestReset(email);
        const token = linkTo(email).pathname.split('/').at(-1) ?? '';
        expect(token).not.toBe('');

        const [row] = await db
            .select()
            .from(verifications)
            .orderBy(desc(verifications.createdAt))
            .limit(1);
        expect(row?.identifier).not.toContain(token);
        expect(row?.value).not.toContain(token);
        const lifetime = Date.parse(row?.expiresAt ?? '') - before;
        expect(lifetime).toBeGreaterThan(29 * 60_000);
        expect(lifetime).toBeLessThanOrEqual(31 * 60_000);
    });

    it('sets a new password once, and signs out every device', async () => {
        const email = freshEmail();
        const oldCookie = sessionCookie(await signUpVerified({ email }));
        await requestReset(email);

        // The link leads to the app's reset page with the token.
        const landing = await open(linkTo(email));
        expect(landing.status).toBe(302);
        const page = new URL(landing.headers.get('location') ?? '', LOCAL);
        expect(page.pathname).toBe('/reset-password');
        const token = page.searchParams.get('token') ?? '';
        expect(token).not.toBe('');

        const newPassword = 'a brand new passphrase';
        const reset = await call('/reset-password', {
            body: { token, newPassword },
        });
        expect(reset.status).toBe(200);

        const old = await call('/get-session', { cookie: oldCookie });
        expect(await old.json()).toBeNull();
        const withOld = await call('/sign-in/email', {
            body: { email, password: PASSWORD },
        });
        expect(withOld.status).toBe(401);
        const withNew = await call('/sign-in/email', {
            body: { email, password: newPassword },
        });
        expect(withNew.status).toBe(200);

        const again = await call('/reset-password', {
            body: { token, newPassword: 'yet another passphrase' },
        });
        expect(again.status).toBe(400);
    });
});

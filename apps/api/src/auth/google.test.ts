import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDb } from '../db';
import { accounts, sessions, users } from '../db/schema';
import app from '../index';
import {
    CLIENT_ID,
    GOOGLE_TOKEN_URL,
    googleTokens,
    type Profile,
} from '../../test/google';

// Google login end to end, with a stand-in for Google's token endpoint: the
// app's redirect to Google, Google's return to the callback, and what that
// does to accounts (DESIGN.md, Authentication, Google login).

const db = createDb(env.DB);
const LOCAL = 'http://localhost';
const PASSWORD = 'correct horse battery staple';

let requests = 0;
const nextIp = () => `203.0.113.${++requests % 250}`;

const post = (path: string, body: unknown, origin = LOCAL) =>
    app.request(
        `${origin}/api/auth${path}`,
        {
            method: 'POST',
            body: JSON.stringify(body),
            headers: {
                origin,
                'sec-fetch-site': 'same-origin',
                'content-type': 'application/json',
                'cf-connecting-ip': nextIp(),
            },
        },
        env,
    );

/** The `name=value` pairs of a response's cookies, to send back. */
const cookiesOf = (res: Response) =>
    res.headers
        .getSetCookie()
        .map((cookie) => cookie.split(';')[0] ?? '')
        .filter((pair) => !pair.endsWith('='))
        .join('; ');

let tokenRequests: URLSearchParams[] = [];
let profile: Profile;

beforeEach(() => {
    tokenRequests = [];
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url !== GOOGLE_TOKEN_URL) {
            throw new Error(`Unexpected fetch: ${url}`);
        }
        const body = init?.body;
        tokenRequests.push(
            body instanceof URLSearchParams
                ? body
                : new URLSearchParams(typeof body === 'string' ? body : ''),
        );
        return Promise.resolve(googleTokens(profile));
    });
});
afterEach(() => {
    vi.restoreAllMocks();
});

let counter = 0;
const freshProfile = (fields: Partial<Profile> = {}): Profile => {
    const n = ++counter;
    return {
        sub: `google-${n}`,
        email: `hiker${n}@gmail.com`,
        email_verified: true,
        name: 'Pat Hiker',
        picture: 'https://lh3.googleusercontent.com/a/photo',
        ...fields,
    };
};

/** Starts a Google sign-in as the app's page would. */
const start = async (origin = LOCAL) => {
    const res = await post(
        '/sign-in/social',
        { provider: 'google', callbackURL: '/' },
        origin,
    );
    expect(res.status).toBe(200);
    const { url } = await res.json<{ url: string }>();
    return { google: new URL(url), cookie: cookiesOf(res), res };
};

/** Google sends the browser back to the callback with a code. */
const returnFromGoogle = (state: string, cookie: string, origin = LOCAL) =>
    app.request(
        `${origin}/api/auth/callback/google?code=one-time-code&state=${state}`,
        { headers: { cookie, 'cf-connecting-ip': nextIp() } },
        env,
    );

/** A whole Google sign-in as `as`. */
const signInWithGoogle = async (as: Profile) => {
    profile = as;
    const { google, cookie } = await start();
    return returnFromGoogle(google.searchParams.get('state') ?? '', cookie);
};

const userByEmail = async (email: string) => {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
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

const sessionUser = async (res: Response) => {
    const me = await app.request(
        `${LOCAL}/api/auth/get-session`,
        { headers: { cookie: cookiesOf(res) } },
        env,
    );
    return (await me.json<{ user: { email: string } } | null>())?.user;
};

/** An email sign-up, verified or not. */
const signUpWithPassword = async (email: string, verified: boolean) => {
    const res = await post('/sign-up/email', {
        email,
        password: PASSWORD,
        name: 'Chosen At Sign-up',
        username: `chosen${++counter}`,
    });
    expect(res.status).toBe(200);
    if (verified) {
        await db
            .update(users)
            .set({ emailVerified: true })
            .where(eq(users.email, email));
    }
    return userByEmail(email);
};

describe('starting a Google sign-in', () => {
    it('sends the browser to Google with PKCE, a state and only identity scopes', async () => {
        const { google } = await start();
        expect(google.origin + google.pathname).toBe(
            'https://accounts.google.com/o/oauth2/v2/auth',
        );
        const params = google.searchParams;
        expect(params.get('client_id')).toBe(CLIENT_ID);
        expect(params.get('redirect_uri')).toBe(
            `${LOCAL}/api/auth/callback/google`,
        );
        expect(params.get('response_type')).toBe('code');
        expect(params.get('code_challenge_method')).toBe('S256');
        expect(params.get('code_challenge')).toMatch(/^[\w-]{43}$/);
        expect(params.get('state')).toMatch(/^[\w-]{32,}$/);
        expect(params.get('prompt')).toBe('select_account');
        expect(new Set(params.get('scope')?.split(' '))).toEqual(
            new Set(['openid', 'email', 'profile']),
        );
    });

    it('returns to the request’s own origin, in a __Host- state cookie on https', async () => {
        const origin = 'https://beta.example.com';
        const { google, res } = await start(origin);
        expect(google.searchParams.get('redirect_uri')).toBe(
            `${origin}/api/auth/callback/google`,
        );
        const [cookie] = res.headers.getSetCookie();
        expect(cookie).toMatch(/^__Host-wwt\.state=/);
        expect(cookie).toMatch(/; Secure/i);
        expect(cookie).toMatch(/; HttpOnly/i);
        expect(cookie).not.toMatch(/; Domain=/i);
    });

    it('is refused from another site', async () => {
        const res = await app.request(
            `${LOCAL}/api/auth/sign-in/social`,
            {
                method: 'POST',
                body: JSON.stringify({ provider: 'google' }),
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
});

describe("Google's return", () => {
    it('creates a verified account with a username, and signs in', async () => {
        const as = freshProfile({ email: 'Pat.Hiker+trips@gmail.com' });
        const res = await signInWithGoogle(as);
        expect(res.status).toBe(302);
        expect(res.headers.get('location')).toBe('/');

        // The code went back to Google with the PKCE verifier.
        expect(tokenRequests).toHaveLength(1);
        expect(tokenRequests[0]?.get('code')).toBe('one-time-code');
        expect(tokenRequests[0]?.get('code_verifier')).toMatch(
            /^[\w-]{43,128}$/,
        );

        const user = await userByEmail('pat.hiker+trips@gmail.com');
        expect(user).toMatchObject({
            displayName: 'Pat Hiker',
            username: 'pat.hiker',
            emailVerified: true,
            plan: 'free',
            isAdmin: false,
        });
        expect(await providersOf(user?.id ?? '')).toEqual(['google']);
        expect((await sessionUser(res))?.email).toBe(
            'pat.hiker+trips@gmail.com',
        );
    });

    it('signs a returning user in to the same account', async () => {
        const as = freshProfile();
        await signInWithGoogle(as);
        const first = await userByEmail(as.email);
        const again = await signInWithGoogle(as);
        expect(again.status).toBe(302);
        expect((await sessionUser(again))?.email).toBe(as.email);
        expect(await userByEmail(as.email)).toMatchObject({ id: first?.id });
        expect(await providersOf(first?.id ?? '')).toEqual(['google']);
    });

    it('keeps none of Google’s tokens, nor its photo', async () => {
        const as = freshProfile();
        // The first sign-in creates the account; the second updates it.
        for (let signIn = 0; signIn < 2; signIn++) {
            expect((await signInWithGoogle(as)).status).toBe(302);
            const user = await userByEmail(as.email);
            expect(user).toMatchObject({ image: null });
            const [account] = await db
                .select()
                .from(accounts)
                .where(eq(accounts.userId, user?.id ?? ''));
            expect(account).toMatchObject({
                accountId: as.sub,
                accessToken: null,
                refreshToken: null,
                idToken: null,
                accessTokenExpiresAt: null,
                refreshTokenExpiresAt: null,
            });
        }
    });

    it('keeps no tokens when it links to an account with a password', async () => {
        const as = freshProfile();
        const user = await signUpWithPassword(as.email, true);
        await signInWithGoogle(as);
        const saved = await db
            .select()
            .from(accounts)
            .where(eq(accounts.userId, user?.id ?? ''));
        expect(saved).toHaveLength(2);
        for (const { accessToken, idToken } of saved) {
            expect({ accessToken, idToken }).toEqual({
                accessToken: null,
                idToken: null,
            });
        }
        // The password isn't touched.
        expect(
            saved.find(({ providerId }) => providerId === 'credential')
                ?.password,
        ).toEqual(expect.any(String));
    });

    it('refuses an email Google has not verified', async () => {
        const as = freshProfile({ email_verified: false });
        const res = await signInWithGoogle(as);
        expect(res.status).toBe(302);
        const location = new URL(res.headers.get('location') ?? '', LOCAL);
        expect(location.pathname).toBe('/sign-in');
        expect(location.searchParams.get('error')).not.toBeNull();
        expect(await userByEmail(as.email)).toBeUndefined();
        expect(cookiesOf(res)).not.toContain('session_token');
    });

    it('refuses a return without the state cookie of the browser that started it', async () => {
        profile = freshProfile();
        const { google } = await start();
        const res = await returnFromGoogle(
            google.searchParams.get('state') ?? '',
            '',
        );
        expect(res.status).toBe(302);
        expect(res.headers.get('location')).toMatch(/\/sign-in\?error=/);
        expect(tokenRequests).toEqual([]);
        expect(await userByEmail(profile.email)).toBeUndefined();
    });

    it('refuses a state that was already used', async () => {
        profile = freshProfile();
        const { google, cookie } = await start();
        const state = google.searchParams.get('state') ?? '';
        expect((await returnFromGoogle(state, cookie)).status).toBe(302);
        const replay = await returnFromGoogle(state, cookie);
        expect(replay.headers.get('location')).toMatch(/\/sign-in\?error=/);
        expect(tokenRequests).toHaveLength(1);
    });
});

describe('an existing account with the same email', () => {
    it('is linked when its email is verified', async () => {
        const as = freshProfile();
        const existing = await signUpWithPassword(as.email, true);
        const res = await signInWithGoogle(as);
        expect((await sessionUser(res))?.email).toBe(as.email);

        const after = await userByEmail(as.email);
        expect(after?.id).toBe(existing?.id);
        // Nothing the owner chose changes, and the password still works.
        expect(after?.displayName).toBe('Chosen At Sign-up');
        expect(after?.username).toBe(existing?.username);
        expect(await providersOf(after?.id ?? '')).toEqual([
            'credential',
            'google',
        ]);
        const withPassword = await post('/sign-in/email', {
            email: as.email,
            password: PASSWORD,
        });
        expect(withPassword.status).toBe(200);
    });

    it('is claimed when its email was never verified: the password goes', async () => {
        const as = freshProfile({ name: 'Real Owner' });
        const squatter = await signUpWithPassword(as.email, false);
        const res = await signInWithGoogle(as);
        expect((await sessionUser(res))?.email).toBe(as.email);

        const after = await userByEmail(as.email);
        expect(after?.id).toBe(squatter?.id);
        expect(after).toMatchObject({
            emailVerified: true,
            displayName: 'Real Owner',
        });
        expect(after?.username).not.toBe(squatter?.username);
        expect(await providersOf(after?.id ?? '')).toEqual(['google']);

        // Whoever chose the password can't use it.
        const withPassword = await post('/sign-in/email', {
            email: as.email,
            password: PASSWORD,
        });
        expect(withPassword.status).toBe(401);
        const rows = await db
            .select()
            .from(sessions)
            .where(eq(sessions.userId, after?.id ?? ''));
        expect(rows).toHaveLength(1);
    });

    it('is left alone when Google has not verified the email', async () => {
        const as = freshProfile({ email_verified: false });
        const existing = await signUpWithPassword(as.email, true);
        const res = await signInWithGoogle(as);
        expect(res.headers.get('location')).toMatch(/\/sign-in\?error=/);
        expect(await providersOf(existing?.id ?? '')).toEqual(['credential']);
    });
});

describe('linking Google from settings', () => {
    /** A signed-in password user's cookies. */
    const signedInWithPassword = async (email: string) => {
        await signUpWithPassword(email, true);
        const res = await post('/sign-in/email', { email, password: PASSWORD });
        expect(res.status).toBe(200);
        return cookiesOf(res);
    };

    /** The settings page's link request, then Google's return. */
    const linkGoogle = async (session: string, as: Profile) => {
        profile = as;
        const res = await app.request(
            `${LOCAL}/api/auth/link-social`,
            {
                method: 'POST',
                body: JSON.stringify({
                    provider: 'google',
                    callbackURL: '/settings',
                    errorCallbackURL: '/settings',
                }),
                headers: {
                    origin: LOCAL,
                    'sec-fetch-site': 'same-origin',
                    'content-type': 'application/json',
                    'cf-connecting-ip': nextIp(),
                    cookie: session,
                },
            },
            env,
        );
        expect(res.status).toBe(200);
        const { url } = await res.json<{ url: string }>();
        const state = new URL(url).searchParams.get('state') ?? '';
        return returnFromGoogle(state, `${session}; ${cookiesOf(res)}`);
    };

    it('links a Google account with the same email', async () => {
        const as = freshProfile();
        const session = await signedInWithPassword(as.email);
        const res = await linkGoogle(session, as);
        expect(res.status).toBe(302);
        expect(res.headers.get('location')).toBe('/settings');

        const user = await userByEmail(as.email);
        expect(await providersOf(user?.id ?? '')).toEqual([
            'credential',
            'google',
        ]);
        // Google sign-in now reaches the same account.
        const viaGoogle = await signInWithGoogle(as);
        expect((await sessionUser(viaGoogle))?.email).toBe(as.email);
    });

    it('refuses a Google account with a different email', async () => {
        const email = freshProfile().email;
        const session = await signedInWithPassword(email);
        const res = await linkGoogle(session, freshProfile());
        expect(res.headers.get('location')).toMatch(/^\/settings\?error=/);
        const user = await userByEmail(email);
        expect(await providersOf(user?.id ?? '')).toEqual(['credential']);
    });

    it('needs a session', async () => {
        const res = await post('/link-social', {
            provider: 'google',
            callbackURL: '/settings',
        });
        expect(res.status).toBe(401);
    });
});

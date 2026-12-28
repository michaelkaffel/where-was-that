import { waitUntil } from 'cloudflare:workers';
import {
    newId,
    PASSWORD_MAX_LENGTH,
    PASSWORD_MIN_LENGTH,
    planSchema,
    usernameSchema,
} from '@wwt/shared';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { betterAuth } from 'better-auth/minimal';
import { username } from 'better-auth/plugins/username';
import { createDb, type Db, schema } from '../db';
import { addDefaultCategories } from '../db/categories';
import { befriendWelcomeFriend } from '../db/welcome';
import { sendEmail } from '../email/send';
import {
    emailChangeApprovalEmail,
    newEmailVerificationEmail,
    passwordResetEmail,
    verificationEmail,
} from '../email/templates';
import {
    checkedDisplayName,
    newDisplayName,
    refuseSystemAccount,
} from './account';
import { inBackground } from '../photos/background';
import { deleteUserPhotos } from '../photos/storage';
import { demo } from './demo';
import { checkGoogleIdentity, googleProvider } from './google';
import { hashPassword, verifyPassword } from './password';
import { generateUsername } from './username';

// Better Auth on the Hono API (DESIGN.md, Authentication): email and password
// sign-in, sessions in D1 behind an httpOnly cookie, nothing in localStorage,
// email verification, password reset and Google login (./google.ts). Rate
// limits are in apps/api/src/http/rate-limit.ts.

const MINUTE = 60;
const DAY = 60 * 60 * 24;

/** Sessions last 30 days and are renewed once a day while in use. */
const SESSION_DAYS = 30;

/**
 * How recent a sign-in must be to delete the account without a password, or
 * to unlink Google: Better Auth's `freshAge` (DESIGN.md, Account settings).
 * An admin deleting someone's account needs the same. In seconds.
 */
export const FRESH_SIGN_IN = 5 * MINUTE;

/**
 * Better Auth's cookies, named by us so they can carry the `__Host-` prefix
 * (Better Auth would add `__Secure-`): Secure, no Domain and Path=/, so no
 * other subdomain or path can set or read them. Plain http (local dev and
 * tests on localhost) gets unprefixed names, since `__Host-` requires Secure
 * and WebKit refuses Secure cookies over http.
 */
const COOKIES = [
    'session_token',
    'session_data',
    'dont_remember',
    'account_data',
    // Ties a Google sign-in's return to the browser that started it.
    'state',
] as const;

export const cookieName = (
    origin: string,
    cookie: (typeof COOKIES)[number],
): string =>
    origin.startsWith('https://') ? `__Host-wwt.${cookie}` : `wwt.${cookie}`;

/** The shortest secret accepted: 32 bytes of base64 (`openssl rand -base64 32`). */
const MIN_SECRET_LENGTH = 44;

/** Columns the app sets itself; no sign-up or profile request may set them. */
const appOnly = { required: false, input: false } as const;

/**
 * Google's tokens are dropped before an account is saved: signing in needs
 * only who the person is, and the app never calls Google for them later.
 */
const withoutTokens = <T extends object>(account: T) =>
    Promise.resolve({
        data: {
            ...account,
            accessToken: null,
            refreshToken: null,
            idToken: null,
            accessTokenExpiresAt: null,
            refreshTokenExpiresAt: null,
        },
    });

const createAuth = (env: Env, db: Db, secret: string, origin: string) =>
    betterAuth({
        appName: 'Where Was That',
        // Each Worker serves one origin per request (beta, production, a PR's
        // preview URL, localhost), and the API is on that same origin. The
        // request's own URL is set by Cloudflare's routing, not the client.
        baseURL: origin,
        basePath: '/api/auth',
        secret,
        database: drizzleAdapter(db, { provider: 'sqlite', schema }),
        telemetry: { enabled: false },

        emailAndPassword: {
            enabled: true,
            minPasswordLength: PASSWORD_MIN_LENGTH,
            maxPasswordLength: PASSWORD_MAX_LENGTH,
            password: { hash: hashPassword, verify: verifyPassword },
            // A password reset signs out every device. A password change
            // does the same for other devices: the settings page sends
            // `revokeOtherSessions` with it.
            revokeSessionsOnPasswordReset: true,
            // No session until the email is verified. This also makes
            // sign-up answer the same whether or not the email already has
            // an account (Better Auth's enumeration protection), so sign-up
            // can't be used to check who has one.
            requireEmailVerification: true,
            // Single use, stored hashed (see verification below).
            resetPasswordTokenExpiresIn: 30 * MINUTE,
            sendResetPassword: ({ user, url }) => {
                sendEmail(env, passwordResetEmail(user, url));
                return Promise.resolve();
            },
        },

        // Google login, on Workers that have an OAuth client (GOOGLE_CLIENT_ID
        // and GOOGLE_CLIENT_SECRET). Better Auth sends PKCE and a state
        // value, and keeps the state in D1 for the round trip. PR previews
        // have no client: Google only returns to the exact addresses listed
        // on it.
        socialProviders: googleProvider(env, db),
        // A failed Google sign-in returns to the sign-in page, with the
        // reason in `?error=`.
        onAPIError: { errorURL: `${origin}/sign-in` },

        emailVerification: {
            sendOnSignUp: true,
            // A sign-in with the right password on an unverified account
            // sends a fresh link (the sign-in is still refused).
            sendOnSignIn: true,
            autoSignInAfterVerification: true,
            expiresIn: DAY,
            // Also the second step of an email change, to the new address.
            // Only a verified account can change its email, so a verified
            // user here is changing theirs, not finishing a sign-up.
            sendVerificationEmail: ({ user, url }) => {
                sendEmail(
                    env,
                    user.emailVerified
                        ? newEmailVerificationEmail(user, url)
                        : verificationEmail(user, url),
                );
                return Promise.resolve();
            },
        },

        user: {
            modelName: 'users',
            validateUserInfo: ({ user, source }) =>
                checkGoogleIdentity(db, user, source),
            fields: { name: 'displayName' },
            // A new email needs the current address's approval, then the new
            // address's verification, before it replaces the old one; until
            // then the account keeps its email. An address that already has
            // an account gets the same answer, and no email.
            changeEmail: {
                enabled: true,
                sendChangeEmailConfirmation: ({ user, newEmail, url }) => {
                    sendEmail(
                        env,
                        emailChangeApprovalEmail(user, newEmail, url),
                    );
                    return Promise.resolve();
                },
            },
            // Immediate, with no grace period: the password, or a sign-in
            // within FRESH_SIGN_IN (a fresh Google sign-in for Google-only
            // accounts). Everything the user owns is deleted with them
            // through the tables' cascades. Their photos and avatar in R2 are
            // deleted after that.
            deleteUser: {
                enabled: true,
                beforeDelete: (user) => refuseSystemAccount(db, user.id),
                // Their rows go with the user's; their files don't.
                afterDelete: (user) => {
                    inBackground(deleteUserPhotos(env.PHOTOS, user.id));
                    return Promise.resolve();
                },
            },
            additionalFields: {
                plan: {
                    ...appOnly,
                    type: [...planSchema.options],
                    defaultValue: 'free',
                },
                isAdmin: { ...appOnly, type: 'boolean', defaultValue: false },
                isDemo: { ...appOnly, type: 'boolean', defaultValue: false },
                demoExpiresAt: { ...appOnly, type: 'date' },
                isSystem: { ...appOnly, type: 'boolean', defaultValue: false },
                // Set by the avatar upload (routes/users.ts), not by Better Auth.
                avatarKey: { ...appOnly, type: 'string' },
            },
        },
        session: {
            modelName: 'sessions',
            expiresIn: SESSION_DAYS * DAY,
            updateAge: DAY,
            freshAge: FRESH_SIGN_IN,
        },
        account: {
            modelName: 'accounts',
            // Nothing from Google is kept but the account's id (see
            // withoutTokens), so a sign-in has nothing to update.
            updateAccountOnSignIn: false,
            accountLinking: {
                // A Google sign-in links to the account with the same email
                // only when Google reports the email as verified (Google is
                // not a trusted provider, so Better Auth checks). An account
                // whose own email isn't verified is claimed instead (see
                // checkGoogleIdentity), so Better Auth needn't refuse it.
                enabled: true,
                trustedProviders: [],
                requireLocalEmailVerified: false,
            },
        },
        verification: {
            modelName: 'verifications',
            storeIdentifier: 'hashed',
        },

        plugins: [
            username({
                minUsernameLength: 3,
                maxUsernameLength: 30,
                // Check after lowercasing, with the shared contract's rules.
                validationOrder: { username: 'post-normalization' },
                usernameValidator: (value) =>
                    usernameSchema.safeParse(value).success,
                displayUsername: false,
            }),
            demo(env, db),
        ],

        databaseHooks: {
            account: {
                create: { before: withoutTokens },
                update: { before: withoutTokens },
            },
            user: {
                create: {
                    // A sign-up without a username, such as Google's, gets
                    // one made from the email. The display name is trimmed
                    // and kept within the shared limit (see newDisplayName).
                    before: async (user) => ({
                        data: {
                            ...user,
                            name: newDisplayName(user.name, user.email),
                            // Google's photo: the app has its own avatars.
                            image: null,
                            username:
                                typeof user.username === 'string'
                                    ? user.username
                                    : await generateUsername(db, user.email),
                        },
                    }),
                    // The user row is already saved here, so a failure is
                    // logged rather than failing the sign-up. Listing the
                    // categories creates any that are missing; an account
                    // can do without the welcome friend.
                    after: async (user) => {
                        const results = await Promise.allSettled([
                            addDefaultCategories(db, user.id),
                            befriendWelcomeFriend(db, user.id),
                        ]);
                        for (const result of results) {
                            if (result.status === 'rejected') {
                                console.error(result.reason);
                            }
                        }
                    },
                },
                update: {
                    // A name changed in settings must pass the shared schema.
                    before: (user) =>
                        Promise.resolve(
                            user.name === undefined
                                ? undefined
                                : {
                                      data: {
                                          ...user,
                                          name: checkedDisplayName(user.name),
                                      },
                                  },
                        ),
                },
            },
        },

        advanced: {
            // Lets Better Auth finish work after the response is sent.
            backgroundTasks: { handler: waitUntil },
            database: { generateId: () => newId() },
            // Cloudflare sets this header; clients can't.
            ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] },
            // The cookie names below carry the prefix; see COOKIES.
            useSecureCookies: false,
            defaultCookieAttributes: {
                secure: origin.startsWith('https://'),
                httpOnly: true,
                sameSite: 'lax',
                path: '/',
            },
            cookies: Object.fromEntries(
                COOKIES.map((cookie) => [
                    cookie,
                    { name: cookieName(origin, cookie) },
                ]),
            ),
        },

        // Better Auth's in-memory limiter is per isolate on Workers, so it
        // limits little. Rate limits on login, signup and password reset come
        // with Workers' rate-limiting binding (ROADMAP, step 4).
        rateLimit: { enabled: false },
    });

export type Auth = ReturnType<typeof createAuth>;

/** One Better Auth instance per database binding and origin, kept per isolate. */
const instances = new WeakMap<D1Database, Map<string, Auth>>();

/**
 * Better Auth for this request's origin. Throws if the Worker has no usable
 * BETTER_AUTH_SECRET, so a missing secret fails loudly rather than signing
 * sessions with nothing.
 */
export const getAuth = (env: Env, origin: string): Auth => {
    const secret = env.BETTER_AUTH_SECRET;
    if (typeof secret !== 'string' || secret.length < MIN_SECRET_LENGTH) {
        throw new Error(
            'BETTER_AUTH_SECRET is missing or too short; see DESIGN.md, Authentication.',
        );
    }
    let byOrigin = instances.get(env.DB);
    if (byOrigin === undefined) {
        byOrigin = new Map();
        instances.set(env.DB, byOrigin);
    }
    let auth = byOrigin.get(origin);
    if (auth === undefined) {
        auth = createAuth(env, createDb(env.DB), secret, origin);
        byOrigin.set(origin, auth);
    }
    return auth;
};

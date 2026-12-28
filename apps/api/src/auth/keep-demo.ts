import { keepDemoSchema, type KeepDemoResult } from '@wwt/shared';
import {
    addOAuthServerContext,
    APIError,
    createAuthEndpoint,
    createAuthMiddleware,
    getOAuthState,
    getSessionFromCtx,
} from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { and, eq, ne, or } from 'drizzle-orm';
import * as z from 'zod';
import type { Db } from '../db';
import { convertDemo, findDemo, holdDemo } from '../db/demo';
import { hashToken, newToken } from '../db/invites';
import { accounts, users } from '../db/schema';
import { sendEmail } from '../email/send';
import { keepDemoEmail, keepDemoTakenEmail } from '../email/templates';
import { inBackground } from '../photos/background';
import { deletePhoto } from '../photos/storage';
import { newDisplayName } from './account';
import { DEMO_NAME, DEMO_USERNAME_PREFIX } from './demo-profile';
import { generateUsername } from './username';

// Turning a demo into a real account, in place (DESIGN.md, Demo mode, Keeping
// a demo). Nothing changes until the visitor has proved the email is theirs:
// by the link sent to it, or by Google.

const HOUR_MS = 60 * 60 * 1000;

/** How long the emailed link works, and the demo waits for it. */
const LINK_HOURS = 24;

/**
 * The longest a demo can be made to wait, from when it started. Without it,
 * asking again and again would keep a paid-plan account for free.
 */
const LONGEST_HOURS = 48;

/** Time to finish converting, so the hourly cleanup can't start midway. */
const CONVERTING_MS = 10 * 60 * 1000;

/** The web app's page, which explains an `?error=`. */
export const KEEP_DEMO_PAGE = '/keep-demo';

/** Where a kept demo lands. */
const KEPT_PAGE = '/?kept=demo';

const pendingKey = (userId: string) => `keep-demo:${userId}`;

/** What waits for the link to be opened, in Better Auth's verifications. */
const pendingSchema = z.object({
    tokenHash: z.string(),
    email: z.string(),
    name: z.string(),
    username: z.string(),
    passwordHash: z.string(),
});

const demoEnded = () =>
    APIError.from('FORBIDDEN', {
        code: 'DEMO_ENDED',
        message: 'This demo has ended',
    });

const emailTaken = async (db: Db, email: string): Promise<boolean> =>
    (
        await db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.email, email))
    ).length > 0;

const usernameTaken = async (
    db: Db,
    username: string,
    userId: string,
): Promise<boolean> =>
    (
        await db
            .select({ id: users.id })
            .from(users)
            .where(and(eq(users.username, username), ne(users.id, userId)))
    ).length > 0;

type Identity = {
    email: string;
    name: string;
    username: string;
    passwordHash: string | null;
};

/** Converts a demo that's still running; false if it couldn't be. */
const convert = async (
    env: Env,
    db: Db,
    userId: string,
    identity: Identity,
): Promise<boolean> => {
    if (!(await holdDemo(db, userId, new Date(Date.now() + CONVERTING_MS)))) {
        return false;
    }
    let removedPhotos: (string | null)[];
    try {
        removedPhotos = await convertDemo(db, userId, identity);
    } catch (error) {
        // Such as the email or username being taken at this very moment.
        // Nothing changed, and the demo goes on.
        console.error(error);
        return false;
    }
    // Ones the visitor put on sample places; the sample photos aren't in R2.
    inBackground(
        Promise.all(
            removedPhotos.map((key) => deletePhoto(env.PHOTOS, userId, key)),
        ).then(() => undefined),
    );
    return true;
};

export const keepDemoEndpoints = (env: Env, db: Db) => ({
    /**
     * Asks to keep the visitor's demo. Answers the same whether or not the
     * email has an account, as sign-up does; only the email sent differs.
     */
    keepDemo: createAuthEndpoint(
        KEEP_DEMO_PAGE,
        { method: 'POST', body: keepDemoSchema },
        async (ctx) => {
            const session = await getSessionFromCtx(ctx, {
                disableRefresh: true,
            });
            const demo =
                session === null ? null : await findDemo(db, session.user.id);
            if (demo === null) throw demoEnded();

            const { email, name, username, password } = ctx.body;
            if (await usernameTaken(db, username, demo.id)) {
                throw APIError.from('BAD_REQUEST', {
                    code: 'USERNAME_IS_ALREADY_TAKEN',
                    message: 'Username is already taken. Please try another.',
                });
            }
            const until = new Date(
                Math.min(
                    Date.now() + LINK_HOURS * HOUR_MS,
                    Date.parse(demo.createdAt) + LONGEST_HOURS * HOUR_MS,
                ),
            );
            if (!(await holdDemo(db, demo.id, until))) throw demoEnded();

            // Only the latest link works, so a mistyped address can be fixed.
            const token = newToken();
            const { internalAdapter } = ctx.context;
            const pending: z.infer<typeof pendingSchema> = {
                tokenHash: await hashToken(token),
                email,
                name,
                username,
                passwordHash: await ctx.context.password.hash(password),
            };
            await internalAdapter.deleteVerificationByIdentifier(
                pendingKey(demo.id),
            );
            await internalAdapter.createVerificationValue({
                identifier: pendingKey(demo.id),
                value: JSON.stringify(pending),
                expiresAt: until,
            });

            const url = new URL(`${ctx.context.baseURL}/keep-demo/confirm`);
            url.searchParams.set('demo', demo.id);
            url.searchParams.set('token', token);
            sendEmail(
                env,
                (await emailTaken(db, email))
                    ? keepDemoTakenEmail(email, new URL('/sign-in', url).href)
                    : keepDemoEmail({ email, name }, url.href),
            );
            return ctx.json<KeepDemoResult>({ status: 'check_email' });
        },
    ),

    /** The emailed link: converts the demo, and signs in to the account. */
    confirmKeepDemo: createAuthEndpoint(
        '/keep-demo/confirm',
        {
            method: 'GET',
            query: z.object({
                demo: z.string().max(64),
                token: z.string().max(128),
            }),
        },
        async (ctx) => {
            const { origin } = new URL(ctx.context.baseURL);
            const fail = (code: string) =>
                ctx.redirect(`${origin}${KEEP_DEMO_PAGE}?error=${code}`);
            const { internalAdapter } = ctx.context;
            const { demo: userId, token } = ctx.query;

            // Checked before it's used up, so a wrong token spoils nothing.
            const found = await internalAdapter.findVerificationValue(
                pendingKey(userId),
            );
            if (!found) throw fail('DEMO_LINK');
            const pending = pendingSchema.parse(JSON.parse(found.value));
            if (pending.tokenHash !== (await hashToken(token))) {
                throw fail('DEMO_LINK');
            }
            const { email, name, username, passwordHash } = pending;
            // Someone may have signed up with it since.
            if (await emailTaken(db, email)) throw fail('DEMO_EMAIL_TAKEN');
            const used = await internalAdapter.consumeVerificationValue(
                pendingKey(userId),
            );
            if (used?.id !== found.id) throw fail('DEMO_LINK');

            const kept = await convert(env, db, userId, {
                email,
                name,
                username: (await usernameTaken(db, username, userId))
                    ? await generateUsername(db, email)
                    : username,
                passwordHash,
            });
            const user = kept
                ? await internalAdapter.findUserById(userId)
                : null;
            if (!user) throw fail('DEMO_LINK');
            const session = await internalAdapter.createSession(user.id);
            // Remembered from now on, as any other sign-in is.
            await setSessionCookie(ctx, { session, user }, false);
            throw ctx.redirect(`${origin}${KEPT_PAGE}`);
        },
    ),
});

/**
 * Marks a Google sign-in as keeping this browser's demo, when the page asked
 * for that. The demo's id goes in the server's part of the state, from the
 * session: a browser can't name someone else's.
 */
export const keepDemoHook = {
    matcher: (ctx: { path?: string }) => ctx.path === '/sign-in/social',
    handler: createAuthMiddleware(async (ctx) => {
        const body = ctx.body as { additionalData?: { keepDemo?: unknown } };
        if (body.additionalData?.keepDemo !== true) return;
        const session = await getSessionFromCtx(ctx, { disableRefresh: true });
        if (session?.user.isDemo !== true) throw demoEnded();
        await addOAuthServerContext({ keepDemo: session.user.id });
    }),
};

/** The demo this Google sign-in is meant to keep, if it's for that. */
const demoToKeep = async (): Promise<string | null> => {
    const id = (await getOAuthState())?.serverContext?.keepDemo;
    return typeof id === 'string' ? id : null;
};

export type GoogleProfile = {
    sub: string;
    email: string;
    email_verified: boolean;
    name?: string;
};

/**
 * Runs once Google has said who the visitor is, and before Better Auth looks
 * for their account: gives the demo their email, so that the account Better
 * Auth finds, links and signs in to is the demo itself. Does nothing if
 * they already have an account; refuseOtherAccount then turns them back.
 */
export const keepDemoWithGoogle = async (
    env: Env,
    db: Db,
    profile: GoogleProfile,
): Promise<void> => {
    const userId = await demoToKeep();
    if (userId === null || !profile.email_verified) return;
    const demo = await findDemo(db, userId);
    if (demo === null) return;
    const email = profile.email.toLowerCase();
    const [owner] = await db
        .select({ id: users.id })
        .from(users)
        .leftJoin(accounts, eq(accounts.userId, users.id))
        .where(
            or(
                eq(users.email, email),
                and(
                    eq(accounts.providerId, 'google'),
                    eq(accounts.accountId, profile.sub),
                ),
            ),
        )
        .limit(1);
    if (owner !== undefined) return;

    // What the visitor already chose in settings stays.
    await convert(env, db, userId, {
        email,
        name:
            demo.displayName === DEMO_NAME
                ? newDisplayName(profile.name, email)
                : demo.displayName,
        username: demo.username.startsWith(DEMO_USERNAME_PREFIX)
            ? await generateUsername(db, email)
            : demo.username,
        passwordHash: null,
    });
};

/**
 * When a Google sign-in is meant to keep a demo, the account it reaches must
 * be that demo: never someone's existing account, or a new empty one.
 */
export const refuseOtherAccount = async (
    userId: unknown,
    action: string,
): Promise<{ error: string } | undefined> => {
    const demoId = await demoToKeep();
    if (demoId === null) return undefined;
    const isExisting = action === 'link-account' || action === 'sign-in';
    if (!isExisting) return { error: 'DEMO_ENDED' };
    return userId === demoId ? undefined : { error: 'DEMO_GOOGLE_TAKEN' };
};

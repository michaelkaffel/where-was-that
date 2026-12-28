import { DEMO_HOURS, startDemoSchema } from '@wwt/shared';
import type { BetterAuthPlugin } from 'better-auth';
import {
    APIError,
    createAuthEndpoint,
    createAuthMiddleware,
    getSessionFromCtx,
} from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import type { Db } from '../db';
import { addDemoContent } from '../db/demo';
import { DEMO_NAME, DEMO_USERNAME_PREFIX } from './demo-profile';
import { keepDemoEndpoints, keepDemoHook } from './keep-demo';
import { passesTurnstile } from './turnstile';

// Demo accounts (DESIGN.md, Demo mode), as a Better Auth plugin so a demo's
// session is made and signed like any other.

const HOUR_MS = 60 * 60 * 1000;

/** What a demo account can't do: it has no email, password or Google link. */
export const CLOSED_TO_DEMOS = [
    '/change-email',
    '/change-password',
    '/link-social',
    '/unlink-account',
] as const;

const isClosed = (path: string | undefined) =>
    CLOSED_TO_DEMOS.some((closed) => closed === path);

const unavailable = () =>
    APIError.from('SERVICE_UNAVAILABLE', {
        code: 'DEMO_UNAVAILABLE',
        message: "The demo isn't available right now",
    });

export const demo = (env: Env, db: Db) =>
    ({
        id: 'demo',
        endpoints: {
            /** Makes a new demo account and signs the visitor in to it. */
            startDemo: createAuthEndpoint(
                '/sign-in/demo',
                { method: 'POST', body: startDemoSchema },
                async (ctx) => {
                    let passes: boolean;
                    try {
                        passes = await passesTurnstile(
                            env,
                            ctx.body.token,
                            ctx.headers?.get('cf-connecting-ip') ?? null,
                        );
                    } catch (error) {
                        console.error(error);
                        throw unavailable();
                    }
                    if (!passes) {
                        throw APIError.from('FORBIDDEN', {
                            code: 'DEMO_CHECK_FAILED',
                            message: "Couldn't check that you're a person",
                        });
                    }

                    const { internalAdapter } = ctx.context;
                    const username = `${DEMO_USERNAME_PREFIX}${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`;
                    const now = new Date();
                    const user = await internalAdapter.createUser(
                        {
                            name: DEMO_NAME,
                            username,
                            // Undeliverable by design (RFC 2606).
                            email: `${username}@where-was-that.invalid`,
                            // Nothing to verify, so no email is ever tried.
                            emailVerified: true,
                            plan: 'paid',
                            isDemo: true,
                            demoExpiresAt: new Date(
                                now.getTime() + DEMO_HOURS * HOUR_MS,
                            ),
                            createdAt: now,
                            updatedAt: now,
                        },
                        { method: 'demo' },
                    );
                    try {
                        await addDemoContent(db, user.id, username);
                    } catch (error) {
                        // An empty demo shows nothing: better none.
                        console.error(error);
                        await internalAdapter.deleteUser(user.id);
                        throw unavailable();
                    }

                    // Not remembered: a session of 24 hours that's never
                    // renewed, so it ends no later than the demo.
                    const session = await internalAdapter.createSession(
                        user.id,
                        true,
                    );
                    await setSessionCookie(ctx, { session, user }, true);
                    return ctx.json({ status: 'started' as const });
                },
            ),
            ...keepDemoEndpoints(env, db),
        },
        hooks: {
            before: [
                keepDemoHook,
                {
                    matcher: (ctx) => isClosed(ctx.path),
                    handler: createAuthMiddleware(async (ctx) => {
                        const session = await getSessionFromCtx(ctx, {
                            disableRefresh: true,
                        });
                        if (session?.user.isDemo === true) {
                            throw APIError.from('FORBIDDEN', {
                                code: 'DEMO_ACCOUNT',
                                message: "A demo account can't do that",
                            });
                        }
                    }),
                },
            ],
        },
    }) satisfies BetterAuthPlugin;

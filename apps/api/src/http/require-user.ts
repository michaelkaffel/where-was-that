import type { MiddlewareHandler } from 'hono';
import { getAuth } from '../auth';
import { createDb, type Db } from '../db';
import { ApiFailure } from './failure';

/** What requireUser gives the routes behind it. */
export type SignedIn = {
    Bindings: Env;
    Variables: { db: Db; userId: string; signedInAt: Date };
};

/**
 * Lets only signed-in users through, and tells the route who they are. Only
 * the id, and when they signed in: a check that depends on the user's plan or role reads it from the
 * database at that moment (DESIGN.md, Plans and payments).
 */
export const requireUser =
    (): MiddlewareHandler<SignedIn> => async (c, next) => {
        const auth = getAuth(c.env, new URL(c.req.url).origin);
        const session = await auth.api.getSession({
            headers: c.req.raw.headers,
            // /auth/get-session renews sessions, since its response carries
            // the renewed cookie. Renewing here would move the database's
            // expiry and leave the cookie's behind.
            query: { disableRefresh: true },
        });
        if (session === null) {
            throw new ApiFailure(401, 'unauthorized', 'Sign in first');
        }
        c.set('db', createDb(c.env.DB));
        c.set('userId', session.user.id);
        c.set('signedInAt', session.session.createdAt);
        return next();
    };

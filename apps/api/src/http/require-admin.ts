import type { MiddlewareHandler } from 'hono';
import { isAdmin } from '../db/admin';
import { notFound } from './failure';
import type { SignedIn } from './require-user';

/**
 * Lets only admins through; goes after requireUser. The role is read from the
 * database each time, so removing it takes effect at once. Everyone else gets
 * the same answer as for a route that doesn't exist.
 */
export const requireAdmin =
    (): MiddlewareHandler<SignedIn> => async (c, next) => {
        if (!(await isAdmin(c.var.db, c.var.userId))) throw notFound();
        return next();
    };

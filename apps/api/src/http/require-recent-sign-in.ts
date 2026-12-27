import type { MiddlewareHandler } from 'hono';
import { FRESH_SIGN_IN } from '../auth';
import { ApiFailure } from './failure';
import type { SignedIn } from './require-user';

/**
 * For what a stolen session mustn't be enough to do; goes after requireUser.
 * The same rule as Better Auth's own for deleting an account (DESIGN.md,
 * Account settings).
 */
export const requireRecentSignIn =
    (): MiddlewareHandler<SignedIn> => async (c, next) => {
        if (Date.now() - c.var.signedInAt.getTime() >= FRESH_SIGN_IN * 1000) {
            throw new ApiFailure(
                403,
                'recent_sign_in_needed',
                'Sign in again first',
            );
        }
        return next();
    };

import type { ApiError } from '@wwt/shared';
import type { Context, MiddlewareHandler } from 'hono';
import { ApiFailure } from './failure';

// Rate limits (DESIGN.md, Authentication: Rate limits), through Workers'
// rate-limiting bindings declared in apps/web/cloudflare.config.ts. Their
// counts are approximate and kept per Cloudflare location: enough to stop a
// flood of password guesses or emails, not a billing-grade quota.

type Ctx = Context<{ Bindings: Env }>;

/**
 * The caller's IP address. Cloudflare sets this header on every request and
 * replaces any value a client sends. Local runs have none, and share a key.
 */
export const clientIp = (c: Ctx): string =>
    c.req.header('cf-connecting-ip') ?? 'unknown';

/** Seconds until a refused caller may try again: every limiter's period. */
export const RETRY_AFTER_SECONDS = 60;

const REFUSAL = {
    code: 'rate_limited',
    message: 'Too many attempts. Try again in a minute.',
};

const tooManyRequests = (c: Ctx) => {
    c.header('Retry-After', String(RETRY_AFTER_SECONDS));
    return c.json<ApiError>({ error: REFUSAL }, 429);
};

/**
 * Refuses a request with 429 `rate_limited` once `key` has used up the
 * limiter's allowance. A null key isn't counted.
 */
export const rateLimit =
    (
        limiter: (env: Env) => RateLimit,
        key: (c: Ctx) => string | null | Promise<string | null>,
    ): MiddlewareHandler<{ Bindings: Env }> =>
    async (c, next) => {
        const value = await key(c);
        if (value !== null) {
            const { success } = await limiter(c.env).limit({ key: value });
            if (!success) return tooManyRequests(c);
        }
        return next();
    };

/**
 * Better Auth's endpoints that check a password (each about a second of
 * CPU), send an email, or tell whether an account exists. Every one is a
 * POST.
 */
export const LIMITED_AUTH_PATHS = [
    '/sign-in/email',
    '/sign-in/username',
    '/sign-in/social',
    '/sign-up/email',
    '/verify-password',
    '/change-password',
    '/reset-password',
    '/request-password-reset',
    '/send-verification-email',
    '/change-email',
    '/delete-user',
    '/is-username-available',
    '/keep-demo',
] as const;

/** How an account's email is counted. */
export const accountKey = (email: string): string =>
    `email:${email.trim().toLowerCase()}`;

/**
 * As `rateLimit`, for a route that only learns the key along the way: throws
 * the same refusal.
 */
export const limitByKey = async (
    c: Context,
    limiter: RateLimit,
    key: string,
): Promise<void> => {
    const { success } = await limiter.limit({ key });
    if (success) return;
    c.header('Retry-After', String(RETRY_AFTER_SECONDS));
    throw new ApiFailure(429, REFUSAL.code, REFUSAL.message);
};

/**
 * The account a request is aimed at, from its email or username, so attempts
 * on one account are counted however many addresses they come from. Null
 * when the body names neither. The body is read from a copy, so Better Auth
 * still reads the original.
 */
export const targetAccount = async (c: Ctx): Promise<string | null> => {
    const body: unknown = await c.req.raw
        .clone()
        .json()
        .catch(() => null);
    if (typeof body !== 'object' || body === null) return null;
    const { email, username } = body as Record<string, unknown>;
    if (typeof email === 'string' && email.trim() !== '') {
        return accountKey(email);
    }
    if (typeof username === 'string' && username.trim() !== '') {
        return `username:${username.trim().toLowerCase()}`;
    }
    return null;
};

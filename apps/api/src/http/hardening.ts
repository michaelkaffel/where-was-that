import {
    type ApiError,
    API_SECURITY_HEADERS,
    PHOTO_MAX_BYTES,
} from '@wwt/shared';
import type { MiddlewareHandler } from 'hono';
import { bodyLimit } from 'hono/body-limit';

// Request hardening for every /api route (DESIGN.md, Request hardening).

/** Lets a route whose answers are public replace the default `no-store`. */
export type Cacheable = { Variables: { cacheControl?: string } };

/** Sets the shared security headers on every API response, errors included. */
export const securityHeaders =
    (): MiddlewareHandler<Cacheable> => async (c, next) => {
        await next();
        for (const [name, value] of Object.entries(API_SECURITY_HEADERS)) {
            c.res.headers.set(name, value);
        }
        const cacheControl = c.get('cacheControl');
        if (cacheControl !== undefined && c.res.ok) {
            c.res.headers.set('Cache-Control', cacheControl);
        }
    };

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Refuses requests that change data unless they come from our own pages
 * (CSRF). Browsers send `Sec-Fetch-Site` and `Origin` on these requests and
 * pages can't forge either. Unlike Hono's csrf(), this checks every content
 * type, JSON included, and a request with neither header is refused too.
 * Server-to-server callers, such as a payment webhook, will be exempted by
 * path, each with its own signature check.
 */
export const sameOriginOnly = (): MiddlewareHandler => async (c, next) => {
    if (SAFE_METHODS.has(c.req.method)) return next();
    const fetchSite = c.req.header('sec-fetch-site');
    const origin = c.req.header('origin');
    const ownOrigin = new URL(c.req.url).origin;
    const sameOrigin =
        fetchSite === undefined
            ? origin === ownOrigin
            : fetchSite === 'same-origin' &&
              (origin === undefined || origin === ownOrigin);
    if (!sameOrigin) {
        return c.json<ApiError>(
            {
                error: {
                    code: 'cross_origin_request',
                    message: 'This request must come from the app itself',
                },
            },
            403,
        );
    }
    return next();
};

/**
 * The largest request body the API reads. Bodies are small JSON (the biggest,
 * a share list of 500 friends, is under 40 KB).
 */
export const MAX_BODY_BYTES = 100 * 1024;

/** The one larger body: a photo's two sizes, and the form around them. */
export const MAX_PHOTO_BODY_BYTES =
    PHOTO_MAX_BYTES.display + PHOTO_MAX_BYTES.thumbnail + 4 * 1024;

const PHOTO_PATH = /^\/api\/places\/[^/]+\/photo$/;

const refuseOver = (maxSize: number): MiddlewareHandler =>
    bodyLimit({
        maxSize,
        onError: (c) =>
            c.json<ApiError>(
                {
                    error: {
                        code: 'payload_too_large',
                        message: 'The request body is too large',
                    },
                },
                413,
            ),
    });

/** Refuses bodies over the limit, before they're read into memory. */
export const limitBodySize = (): MiddlewareHandler => {
    const usual = refuseOver(MAX_BODY_BYTES);
    const photo = refuseOver(MAX_PHOTO_BODY_BYTES);
    return (c, next) =>
        c.req.method === 'PUT' && PHOTO_PATH.test(c.req.path)
            ? photo(c, next)
            : usual(c, next);
};

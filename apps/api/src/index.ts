import type { ApiError, SignUpResult } from '@wwt/shared';
import { Hono } from 'hono';
import { getAuth } from './auth';
import { ApiFailure } from './http/failure';
import {
    limitBodySize,
    sameOriginOnly,
    securityHeaders,
} from './http/hardening';
import {
    clientIp,
    LIMITED_AUTH_PATHS,
    rateLimit,
    targetAccount,
} from './http/rate-limit';
import activity from './routes/activity';
import admin from './routes/admin';
import addresses from './routes/addresses';
import blocks from './routes/blocks';
import categories from './routes/categories';
import clientErrors from './routes/client-errors';
import friends from './routes/friends';
import invites from './routes/invites';
import map from './routes/map';
import notifications from './routes/notifications';
import places from './routes/places';
import shared from './routes/shared';
import users from './routes/users';

// The API: one Hono app, served by the Worker under /api/*.
const app = new Hono<{ Bindings: Env }>().basePath('/api');

// Request hardening, before any route (DESIGN.md, Request hardening).
app.use(securityHeaders(), sameOriginOnly(), limitBodySize());

app.get('/health', (c) => c.json({ status: 'ok' }));

// Rate limits on the auth endpoints that cost a password hash, send an email
// or reveal whether an account exists: per caller, and per account aimed at
// (DESIGN.md, Authentication: Rate limits).
for (const path of LIMITED_AUTH_PATHS) {
    app.post(
        `/auth${path}`,
        rateLimit((env) => env.AUTH_RATE_LIMIT, clientIp),
        rateLimit((env) => env.ACCOUNT_RATE_LIMIT, targetAccount),
    );
}
// Each demo is a new account with dozens of rows.
app.post(
    '/auth/sign-in/demo',
    rateLimit((env) => env.DEMO_RATE_LIMIT, clientIp),
);
app.post(
    '/client-errors',
    rateLimit((env) => env.CLIENT_ERRORS_RATE_LIMIT, clientIp),
);

// Open to anyone holding a link, so counted per caller.
app.post(
    '/invites/look',
    rateLimit((env) => env.INVITE_RATE_LIMIT, clientIp),
);

// A successful sign-up answers the same for every email. Better Auth's own
// answer for an email that already has an account is a stand-in user, which
// differs from a real one in small ways (the username, for one); and with no
// session until the email is verified, the app has no use for the user.
app.post('/auth/sign-up/email', async (c, next) => {
    await next();
    if (c.res.ok) {
        c.res = c.json<SignUpResult>({ status: 'check_email' });
    }
});

// Better Auth's endpoints: sign-up, sign-in, sign-out, sessions and the
// user's own account (DESIGN.md, Authentication).
app.on(['GET', 'POST'], '/auth/*', (c) =>
    getAuth(c.env, new URL(c.req.url).origin).handler(c.req.raw),
);
app.route('/client-errors', clientErrors);
app.route('/categories', categories);
app.route('/places', places);
app.route('/users', users);
app.route('/addresses', addresses);
app.route('/friends', friends);
app.route('/blocks', blocks);
app.route('/invites', invites);
app.route('/notifications', notifications);
app.route('/shared', shared);
app.route('/activity', activity);
app.route('/map', map);
app.route('/admin', admin);

// Every error is JSON in the shared ApiError shape, never Hono's default text.
app.notFound((c) =>
    c.json<ApiError>(
        { error: { code: 'not_found', message: 'Not found' } },
        404,
    ),
);

app.onError((err, c) => {
    // A refusal a route threw on purpose, not a fault: nothing to log.
    if (err instanceof ApiFailure) {
        return c.json<ApiError>(
            { error: { code: err.code, message: err.message } },
            err.status,
        );
    }
    console.error(err);
    return c.json<ApiError>(
        { error: { code: 'internal_error', message: 'Something went wrong' } },
        500,
    );
});

export default app;

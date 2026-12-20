import type { ApiError } from '@wwt/shared';
import { Hono } from 'hono';
import {
    limitBodySize,
    sameOriginOnly,
    securityHeaders,
} from './http/hardening';
import clientErrors from './routes/client-errors';

// The API: one Hono app, served by the Worker under /api/*.
const app = new Hono<{ Bindings: Env }>().basePath('/api');

// Request hardening, before any route (DESIGN.md, Request hardening).
app.use(securityHeaders(), sameOriginOnly(), limitBodySize());

app.get('/health', (c) => c.json({ status: 'ok' }));
app.route('/client-errors', clientErrors);

// Every error is JSON in the shared ApiError shape, never Hono's default text.
app.notFound((c) =>
    c.json<ApiError>(
        { error: { code: 'not_found', message: 'Not found' } },
        404,
    ),
);

app.onError((err, c) => {
    console.error(err);
    return c.json<ApiError>(
        { error: { code: 'internal_error', message: 'Something went wrong' } },
        500,
    );
});

export default app;

import type { ApiError } from '@wwt/shared';
import { Hono } from 'hono';

// The API: one Hono app, served by the Worker under /api/*.
const app = new Hono<{ Bindings: Env }>().basePath('/api');

app.get('/health', (c) => c.json({ status: 'ok' }));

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

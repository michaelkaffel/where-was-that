import { type ApiError, clientErrorReportSchema } from '@wwt/shared';
import { Hono } from 'hono';

/**
 * POST /api/client-errors: the web app reports errors it hits in the browser
 * (DESIGN.md, Monitoring). Each is logged with console.error, which Workers
 * Logs records and Workers Issues groups with the API's own errors. Only our
 * own pages can post here (the same-origin check), and each page load sends
 * at most MAX_CLIENT_ERROR_REPORTS.
 */
const clientErrors = new Hono<{ Bindings: Env }>().post('/', async (c) => {
    const body: unknown = await c.req.json().catch(() => undefined);
    const parsed = clientErrorReportSchema.safeParse(body);
    if (!parsed.success) {
        return c.json<ApiError>(
            {
                error: {
                    code: 'invalid_request',
                    message: 'Not a valid error report',
                },
            },
            400,
        );
    }

    const { source, message, stack, path } = parsed.data;
    // Logged as an Error, so Issues reads its name and stack like any other.
    const error = new Error(message);
    error.name = 'BrowserError';
    error.stack = stack ?? `BrowserError: ${message}`;
    console.error(error, { source, path });

    return c.body(null, 204);
});

export default clientErrors;

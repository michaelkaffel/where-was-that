import * as z from 'zod';

/**
 * Where a browser error was caught: an uncaught exception (`error`), a
 * rejected promise nobody handled (`unhandledrejection`), or one the page
 * dealt with that's still worth knowing about (`handled`).
 */
export const clientErrorSourceSchema = z.enum([
    'error',
    'unhandledrejection',
    'handled',
]);

export type ClientErrorSource = z.infer<typeof clientErrorSourceSchema>;

/**
 * Body of POST /api/client-errors: an error the web app hit, which the API
 * writes to Workers Logs, where Workers Issues groups it (DESIGN.md,
 * Monitoring). Only the path is sent, never the query string, and no user
 * data beyond what the message itself carries.
 */
export const clientErrorReportSchema = z.object({
    source: clientErrorSourceSchema,
    message: z.string().min(1).max(1000),
    /** The browser's stack trace, minified: browser source maps aren't published. */
    stack: z.string().max(8000).optional(),
    /** The page's path, such as `/places/123`. */
    path: z.string().startsWith('/').max(500),
});

export type ClientErrorReport = z.infer<typeof clientErrorReportSchema>;

/** The most reports one page load sends, so a loop can't flood the logs. */
export const MAX_CLIENT_ERROR_REPORTS = 10;

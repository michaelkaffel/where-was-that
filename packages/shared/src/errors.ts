import * as z from 'zod';

/**
 * The body of every API error response, whatever the status code, so the web
 * app can read any error the same way. `code` is stable and meant for code
 * (such as `not_found` or `plan_limit`); `message` is plain text for people.
 */
export const apiErrorSchema = z.object({
    error: z.object({
        code: z.string().regex(/^[a-z_]+$/),
        message: z.string(),
    }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;

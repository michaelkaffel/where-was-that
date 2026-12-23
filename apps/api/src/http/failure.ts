import type { ContentfulStatusCode } from 'hono/utils/http-status';

/**
 * A refusal to send as the response, in the shared ApiError shape. Routes and
 * their helpers throw it, and the app's onError answers with it unlogged.
 */
export class ApiFailure extends Error {
    constructor(
        readonly status: ContentfulStatusCode,
        /** Stable, snake_case: what the web app matches on. */
        readonly code: string,
        message: string,
    ) {
        super(message);
        this.name = 'ApiFailure';
    }
}

/** Also the answer for another user's row, so ids can't be probed. */
export const notFound = () => new ApiFailure(404, 'not_found', 'Not found');

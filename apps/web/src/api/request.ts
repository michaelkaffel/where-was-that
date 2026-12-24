import { apiErrorSchema } from '@wwt/shared';
import type * as z from 'zod';
import { NETWORK_ERROR, UNKNOWN_ERROR } from '../auth/api';

// Calls to the app's own API, for TanStack Query (DESIGN.md, Frontend state).
// Every answer is parsed by its shared schema before a component sees it.

/** How long to wait for an answer, so a stalled one can be retried. */
const TIMEOUT_MS = 10_000;

/** A request the API refused, or that never got a usable answer (status 0). */
export class RequestError extends Error {
    constructor(
        readonly status: number,
        /** The API's `error.code`, or NETWORK_ERROR or UNKNOWN_ERROR. */
        readonly code: string,
    ) {
        super(`${status} ${code}`);
        this.name = 'RequestError';
    }
}

type Options = {
    method?: 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    /** Sent as JSON, or as it is when it's a form with files. */
    body?: unknown;
    timeoutMs?: number;
};

const send = async (
    path: string,
    { method, body, timeoutMs = TIMEOUT_MS }: Options,
) => {
    let res: Response;
    let answer: unknown;
    try {
        res = await fetch(`/api${path}`, {
            method,
            signal: AbortSignal.timeout(timeoutMs),
            // The browser sets a form's content type itself.
            ...(body instanceof FormData
                ? { body }
                : body !== undefined && {
                      headers: { 'content-type': 'application/json' },
                      body: JSON.stringify(body),
                  }),
        });
        const text = await res.text();
        answer = text === '' ? null : JSON.parse(text);
    } catch (error) {
        // Not JSON: something other than the API answered.
        throw new RequestError(
            0,
            error instanceof SyntaxError ? UNKNOWN_ERROR : NETWORK_ERROR,
        );
    }
    if (!res.ok) {
        const parsed = apiErrorSchema.safeParse(answer);
        throw new RequestError(
            res.status,
            parsed.success ? parsed.data.error.code : UNKNOWN_ERROR,
        );
    }
    return answer;
};

/** Sends a request and parses its answer with `schema`. */
export const request = async <Schema extends z.ZodType>(
    path: string,
    schema: Schema,
    options: Options = {},
): Promise<z.output<Schema>> => schema.parse(await send(path, options));

/** Sends a request whose answer has no body. */
export const requestNothing = async (
    path: string,
    options: Options,
): Promise<void> => {
    await send(path, options);
};

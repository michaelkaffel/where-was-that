import { idSchema } from '@wwt/shared';
import type { Context } from 'hono';
import { ApiFailure, notFound } from './failure';

/** What the parsers need of a shared zod schema. */
type Schema<Output> = {
    safeParse: (
        value: unknown,
    ) =>
        | { success: true; data: Output }
        | { success: false; error: { issues: { message: string }[] } };
};

const parsedOr400 = <Output>(
    value: unknown,
    schema: Schema<Output>,
): Output => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
        throw new ApiFailure(
            400,
            'invalid_request',
            parsed.error.issues[0]?.message ?? 'Not a valid request',
        );
    }
    return parsed.data;
};

/** The request's JSON body, parsed by a shared schema, or a 400. */
export const parseBody = async <Output>(
    c: Context,
    schema: Schema<Output>,
): Promise<Output> =>
    parsedOr400(await c.req.json().catch(() => undefined), schema);

/** The query string, parsed by a shared schema, or a 400. */
export const parseQuery = <Output>(
    c: Context,
    schema: Schema<Output>,
): Output => parsedOr400(c.req.query(), schema);

/** An id in the path. One that isn't an id can't match a row: a 404. */
export const pathId = (param: string | undefined): string => {
    const parsed = idSchema.safeParse(param);
    if (!parsed.success) throw notFound();
    return parsed.data;
};

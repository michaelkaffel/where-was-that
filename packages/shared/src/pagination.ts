import * as z from 'zod';
import { idSchema } from './ids';

// Long lists (activity, notifications) come a page at a time, newest first.
// Ids are UUIDv7, so they sort by creation time: the cursor is simply the id
// of the last item on the previous page.

/**
 * The query string of a paged list, such as `?before=<id>&limit=20`. Query
 * values arrive as text, so `limit` is coerced to a number.
 */
export const pageQuerySchema = z.object({
    /** Items older than this one; leave out for the first page. */
    before: idSchema.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type PageQueryInput = z.input<typeof pageQuerySchema>;
export type PageQuery = z.output<typeof pageQuerySchema>;

/** A page of `item`, with the cursor for the next page, or null on the last one. */
export const pageSchema = <Item extends z.ZodType>(item: Item) =>
    z.object({
        items: z.array(item),
        nextCursor: idSchema.nullable(),
    });

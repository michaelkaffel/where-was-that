import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

/**
 * A Drizzle client over the Worker's D1 binding. Its casing must match
 * drizzle.config.ts, so camelCase keys map to the snake_case columns.
 */
export const createDb = (d1: D1Database) =>
    drizzle(d1, { schema, casing: 'snake_case' });

export type Db = ReturnType<typeof createDb>;

export { schema };

import { type SQL, type SQLWrapper, sql } from 'drizzle-orm';
import { integer, text } from 'drizzle-orm/sqlite-core';

// How each contract format is stored in D1 (DESIGN.md, Decisions: Contract
// formats and D1 storage). Every value is stored in the form the API sends,
// so a row maps to JSON without conversion.

/** A row id: a lowercase UUIDv7 as text, or a Better Auth user id. */
export const id = () => text();

/**
 * A moment as ISO 8601 text in UTC with milliseconds, the form
 * `Date#toISOString()` writes, so moments sort and compare as strings.
 */
export const moment = () => text();

/**
 * SQLite's clock in the same ISO 8601 form, for columns the database fills in,
 * such as `created_at`. `%f` is seconds with milliseconds (`05.123`).
 */
export const NOW = sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`;

/** A moment the database fills in when the row is inserted. */
export const createdAt = () => moment().notNull().default(NOW);

/** A calendar day as `YYYY-MM-DD` text. */
export const calendarDate = () => text();

/**
 * Text limited to a shared zod enum's options, such as `planSchema.options`.
 * The type only narrows the column; pair it with an `isOneOf` CHECK so the
 * database enforces the list too.
 */
export const enumText = <T extends string>(options: readonly T[]) =>
    // Drizzle wants a non-empty tuple; a zod enum always has options.
    text({ enum: options as readonly [T, ...T[]] });

/** A boolean as 0 or 1, the way SQLite stores them. */
export const flag = () => integer({ mode: 'boolean' });

/**
 * SQL for a CHECK constraint that keeps `column` to `values`, such as the
 * options of a shared zod enum. The values are constants from the contract,
 * inlined because DDL can't take parameters.
 */
export const isOneOf = (column: SQLWrapper, values: readonly string[]): SQL => {
    const quoted = values.map((value) => {
        if (!/^[a-z_]+$/.test(value)) {
            throw new Error(`Unexpected enum value in a CHECK: ${value}`);
        }
        // The one raw SQL in the app: checked constants, for DDL only.
        // eslint-disable-next-line no-restricted-syntax -- values are checked above
        return sql.raw(`'${value}'`);
    });
    return sql`${column} in (${sql.join(quoted, sql`, `)})`;
};

import { type SQL, type SQLWrapper, sql } from 'drizzle-orm';

// Text search that treats the user's text literally (DESIGN.md, SQL safety).
// The text is always a bound parameter; these helpers also stop LIKE's own
// wildcards in it from matching more than the user typed.

const LIKE_ESCAPE = '\\';

/** Escapes LIKE's wildcards (`%`, `_`) and the escape character itself. */
export const escapeLike = (text: string): string =>
    text.replace(/[\\%_]/g, (char) => `${LIKE_ESCAPE}${char}`);

/**
 * Matches rows where `column` contains `text`, case-insensitively for ASCII
 * (SQLite's LIKE). For example: `where(containsText(places.title, query))`.
 */
export const containsText = (column: SQLWrapper, text: string): SQL =>
    sql`${column} like ${`%${escapeLike(text)}%`} escape ${LIKE_ESCAPE}`;

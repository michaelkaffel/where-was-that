import * as z from 'zod';

/**
 * A moment in time, as an ISO 8601 string in UTC, the form `Date#toISOString()`
 * writes (`2026-12-18T17:04:05.123Z`). Offsets such as `+02:00` are rejected,
 * so timestamps sort and compare correctly as plain strings.
 */
export const timestampSchema = z.iso.datetime();

export type Timestamp = z.infer<typeof timestampSchema>;

/**
 * A calendar day with no time or zone, such as the day a place was visited:
 * `YYYY-MM-DD`. Impossible dates (`2026-02-30`) are rejected.
 */
export const calendarDateSchema = z.iso.date();

export type CalendarDate = z.infer<typeof calendarDateSchema>;

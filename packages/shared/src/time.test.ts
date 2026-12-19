import { describe, expect, it } from 'vitest';
import { calendarDateSchema, timestampSchema } from './time';

describe('timestampSchema', () => {
    it('accepts what Date#toISOString() writes', () => {
        expect(
            timestampSchema.safeParse(new Date().toISOString()).success,
        ).toBe(true);
    });

    it('accepts UTC without milliseconds', () => {
        expect(timestampSchema.safeParse('2026-12-18T17:04:05Z').success).toBe(
            true,
        );
    });

    it('rejects offsets, so timestamps compare as strings', () => {
        expect(
            timestampSchema.safeParse('2026-12-18T19:04:05+02:00').success,
        ).toBe(false);
    });

    it('rejects a date alone or a time with no zone', () => {
        expect(timestampSchema.safeParse('2026-12-18').success).toBe(false);
        expect(timestampSchema.safeParse('2026-12-18T17:04:05').success).toBe(
            false,
        );
    });
});

describe('calendarDateSchema', () => {
    it('accepts a real day', () => {
        expect(calendarDateSchema.safeParse('2026-02-28').success).toBe(true);
        expect(calendarDateSchema.safeParse('2028-02-29').success).toBe(true);
    });

    it('rejects impossible days', () => {
        expect(calendarDateSchema.safeParse('2026-02-29').success).toBe(false);
        expect(calendarDateSchema.safeParse('2026-13-01').success).toBe(false);
    });

    it('rejects a timestamp', () => {
        expect(
            calendarDateSchema.safeParse('2026-12-18T17:04:05Z').success,
        ).toBe(false);
    });
});

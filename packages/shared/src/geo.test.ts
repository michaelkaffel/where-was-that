import { describe, expect, it } from 'vitest';
import { coordinatesSchema } from './geo';

describe('coordinatesSchema', () => {
    it('accepts a pin', () => {
        expect(
            coordinatesSchema.safeParse({ lat: 44.4605, lng: -110.8281 })
                .success,
        ).toBe(true);
    });

    it('accepts the edges of the range', () => {
        expect(coordinatesSchema.safeParse({ lat: 90, lng: 180 }).success).toBe(
            true,
        );
        expect(
            coordinatesSchema.safeParse({ lat: -90, lng: -180 }).success,
        ).toBe(true);
    });

    it('rejects values out of range', () => {
        expect(
            coordinatesSchema.safeParse({ lat: 90.0001, lng: 0 }).success,
        ).toBe(false);
        expect(
            coordinatesSchema.safeParse({ lat: 0, lng: -180.0001 }).success,
        ).toBe(false);
    });

    it('rejects swapped-looking and non-numeric input', () => {
        expect(
            coordinatesSchema.safeParse({ lat: -110.8281, lng: 44.4605 })
                .success,
        ).toBe(false);
        expect(
            coordinatesSchema.safeParse({ lat: '44.46', lng: -110.83 }).success,
        ).toBe(false);
        expect(
            coordinatesSchema.safeParse({ lat: Number.NaN, lng: 0 }).success,
        ).toBe(false);
    });

    it('requires both values', () => {
        expect(coordinatesSchema.safeParse({ lat: 44.46 }).success).toBe(false);
    });
});

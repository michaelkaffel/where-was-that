import { describe, expect, it } from 'vitest';
import { MAP_PLACES, QUESTIONS } from './content';
import { NORTH_AMERICA, pointOn } from './maps';

describe('a point on a map picture', () => {
    it('is in the middle at its center', () => {
        const { x, y } = pointOn(NORTH_AMERICA, NORTH_AMERICA.center);
        expect(x).toBeCloseTo(0.5);
        expect(y).toBeCloseTo(0.5);
    });

    it('is to the right going east, and down going south', () => {
        const { lat, lng } = NORTH_AMERICA.center;
        const { x, y } = pointOn(NORTH_AMERICA, {
            lat: lat - 5,
            lng: lng + 5,
        });
        // A degree is as wide as the zoom says: 512 * 2 ** 4.05 / 360 pixels.
        expect(x).toBeCloseTo(0.5 + (5 * 23.556) / 1800, 3);
        expect(y).toBeGreaterThan(0.5);
    });

    it('is on the picture for every place shown', () => {
        for (const place of [...MAP_PLACES, ...QUESTIONS]) {
            const { x, y } = pointOn(NORTH_AMERICA, place);
            expect(Math.min(x, y)).toBeGreaterThan(0);
            expect(Math.max(x, y)).toBeLessThan(1);
        }
    });
});

import { describe, expect, it } from 'vitest';
import { centerSquare, fitWithin } from './compress';

// Only the arithmetic: jsdom has no canvas. Real photos are compressed in
// e2e/photos.spec.ts.

describe('fitWithin', () => {
    it.each([
        ['wide', [4000, 3000], [1600, 1200]],
        ['tall', [3000, 4000], [1200, 1600]],
        ['small, which stays as it is', [800, 600], [800, 600]],
        ['a thin panorama', [20_000, 5], [1600, 1]],
    ] as const)('fits a photo that is %s', (_name, from, to) => {
        const [width, height] = from;
        const fitted = fitWithin({ width, height }, 1600);
        expect([fitted.width, fitted.height]).toEqual(to);
    });
});

describe('centerSquare', () => {
    it.each([
        ['wide', [4000, 3000], [500, 0, 3000, 256]],
        ['tall', [3000, 4000], [0, 500, 3000, 256]],
        ['small, which stays as it is', [120, 100], [10, 0, 100, 100]],
    ] as const)('takes the middle of a photo that is %s', (_name, from, to) => {
        const [width, height] = from;
        const frame = centerSquare({ width, height }, 256);
        expect([frame.x, frame.y, frame.fromWidth, frame.width]).toEqual(to);
        expect(frame.fromHeight).toBe(frame.fromWidth);
        expect(frame.height).toBe(frame.width);
    });
});

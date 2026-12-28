import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { BADGE, PIN } from '../src/brand/shapes.ts';

// A reminder to run `pnpm brand` after changing the shapes.
it.each([
    ['../../docs/brand/pin.svg', [PIN.outline, PIN.peaks]],
    ['../../docs/brand/badge.svg', [BADGE.sky, BADGE.river]],
    ['public/favicon.svg', [PIN.outline, PIN.smallPeaks]],
])('%s has the current shapes', (path, shapes) => {
    const file = readFileSync(path, 'utf8');
    for (const shape of shapes) expect(file).toContain(shape);
});

import { CATEGORY_COLORS } from '@wwt/shared';
import { expect, it } from 'vitest';
import css from '../styles/tokens.css?raw';

// An unknown custom property fails silently, so a name with no shade would
// only show as a missing pin.
it('every category color has a shade of its own', () => {
    const shades = [...css.matchAll(/--category-([a-z]+): (#[0-9a-f]{6});/g)];
    expect(shades.map(([, name]) => name)).toEqual([...CATEGORY_COLORS]);
    expect(new Set(shades.map(([, , hex]) => hex)).size).toBe(shades.length);
});

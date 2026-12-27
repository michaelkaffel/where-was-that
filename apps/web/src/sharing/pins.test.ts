import { newId, type SharedPlace } from '@wwt/shared';
import { expect, it } from 'vitest';
import { friendColors } from './pins';

const placeOf = (id: string, displayName: string) =>
    ({ owner: { id, displayName } }) as SharedPlace;

it('gives up to six friends a color each, the same on every map', () => {
    const places = ['Fay', 'Eli', 'Dee', 'Cal', 'Bo', 'Al'].map((name) =>
        placeOf(newId(), name),
    );
    const colors = friendColors([...places, ...places]);
    expect(new Set(colors.values()).size).toBe(6);
    // Whatever order the places come in.
    expect(friendColors(places.toReversed())).toEqual(colors);
});

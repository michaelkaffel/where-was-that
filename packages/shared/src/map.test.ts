import { describe, expect, it } from 'vitest';
import { mapTileSchema } from './map';

const tile = (build: string, z: string, x: string, y: string) =>
    mapTileSchema.safeParse({ build, z, x, y });

describe('mapTileSchema', () => {
    it('reads the numbers from the path', () => {
        expect(tile('20261222', '15', '32767', '0').data).toEqual({
            build: '20261222',
            z: 15,
            x: 32767,
            y: 0,
        });
    });

    it.each([
        ['a tile past the edge', '20261222', '1', '2', '0'],
        ['a zoom the map lacks', '20261222', '16', '0', '0'],
        ['a negative number', '20261222', '1', '-1', '0'],
        ['a fraction', '20261222', '1', '0.5', '0'],
        ['a build that is not a date', '../secrets', '0', '0', '0'],
    ])('refuses %s', (_name, build, z, x, y) => {
        expect(tile(build, z, x, y).success).toBe(false);
    });
});

import { env } from 'cloudflare:test';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { expectError, send } from '../../test/api-client';

// Basemap tiles from R2, read from a real sample (test/fixtures/README.md).

const BUILD = '20261222';
const { TEST_MAP } = env as typeof env & { TEST_MAP: ArrayBuffer };

/** The tile that holds Suttle Lake at each zoom. */
const tileAt = (z: number) => {
    const [lng, lat] = [-121.8, 44.42];
    const rad = (lat * Math.PI) / 180;
    const x = Math.floor(((lng + 180) / 360) * 2 ** z);
    const y = Math.floor(
        ((1 - Math.asinh(Math.tan(rad)) / Math.PI) / 2) * 2 ** z,
    );
    return `/map/${BUILD}/${z}/${x}/${y}`;
};

beforeAll(async () => {
    await env.MAP_TILES.put(`${BUILD}.pmtiles`, TEST_MAP);
});

describe('GET /api/map/:build/:z/:x/:y', () => {
    it.each([0, 7, 15])(
        'serves a tile at zoom %i, cacheable for good',
        async (z) => {
            // No session: the map is public.
            const res = await send('GET', tileAt(z));
            expect(res.status).toBe(200);
            expect(res.headers.get('content-type')).toBe(
                'application/vnd.mapbox-vector-tile',
            );
            expect(res.headers.get('cache-control')).toMatch(
                /public.*immutable/,
            );
            expect(res.headers.get('x-content-type-options')).toBe('nosniff');
            const bytes = new Uint8Array(await res.arrayBuffer());
            // A vector tile starts with a layer (field 3), uncompressed.
            expect(bytes[0]).toBe(0x1a);
        },
    );

    it('answers a repeat from the cache, whatever its query', async () => {
        const path = tileAt(9);
        const first = await (await send('GET', path)).arrayBuffer();
        const get = vi.spyOn(env.MAP_TILES, 'get');
        await vi.waitFor(async () => {
            get.mockClear();
            const again = await send('GET', `${path}?extra=1`);
            expect(await again.arrayBuffer()).toEqual(first);
            expect(again.headers.get('cache-control')).toMatch(/immutable/);
            expect(get).not.toHaveBeenCalled();
        });
        get.mockRestore();
    });

    it('answers 204 where nothing is mapped', async () => {
        const res = await send('GET', `/map/${BUILD}/15/0/0`);
        expect(res.status).toBe(204);
    });

    it.each([
        ['a tile that cannot exist', `/map/${BUILD}/1/5/0`],
        ['a build that is not there', '/map/20200101/0/0/0'],
        ['a name that is not a build', '/map/secrets/0/0/0'],
    ])('answers 404 for %s, uncached', async (_name, path) => {
        const res = await send('GET', path);
        expect(res.headers.get('cache-control')).toBe('no-store');
        await expectError(res, 404, 'not_found');
    });
});

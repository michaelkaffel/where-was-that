import { waitUntil } from 'cloudflare:workers';
import { mapTileSchema } from '@wwt/shared';
import { Hono } from 'hono';
import { PMTiles, type RangeResponse, ResolvedValueCache } from 'pmtiles';
import { notFound } from '../http/failure';
import type { Cacheable } from '../http/hardening';

/** A tile's address names its build, so what it holds never changes. */
const CACHE_CONTROL = 'public, max-age=31536000, immutable';

/**
 * The file's directories, kept per isolate: a tile needs one to three of
 * them, and each is a read from R2. This cache holds values, not promises,
 * which Workers can't share between requests.
 */
const directories = new ResolvedValueCache(64);

/** Reads parts of one file in the map bucket, the way PMTiles asks for them. */
const r2Source = (bucket: R2Bucket, key: string) => ({
    getKey: () => key,
    getBytes: async (
        offset: number,
        length: number,
    ): Promise<RangeResponse> => {
        const part = await bucket.get(key, { range: { offset, length } });
        // No such build.
        if (part === null) throw notFound();
        return { data: await part.arrayBuffer(), etag: part.etag };
    },
});

/**
 * GET /api/map/:build/:z/:x/:y: one tile of the basemap (DESIGN.md, Maps).
 * Public, like the OpenStreetMap data it holds, and cached at Cloudflare's
 * edge, so most tiles never reach R2.
 */
const map = new Hono<{ Bindings: Env } & Cacheable>().get(
    '/:build/:z/:x/:y',
    async (c) => {
        const parsed = mapTileSchema.safeParse(c.req.param());
        if (!parsed.success) throw notFound();
        const { build, z, x, y } = parsed.data;

        // Without the query string, so extra ones can't get past the cache.
        const cacheKey = new URL(c.req.path, c.req.url).href;
        const cached = await caches.default.match(cacheKey);
        c.set('cacheControl', CACHE_CONTROL);
        if (cached !== undefined) return new Response(cached.body, cached);

        const archive = new PMTiles(
            r2Source(c.env.MAP_TILES, `${build}.pmtiles`),
            directories,
        );
        const tile = await archive.getZxy(z, x, y);
        // Nothing is mapped there, such as open ocean.
        if (tile === undefined) return c.body(null, 204);

        const res = new Response(tile.data, {
            headers: {
                'Content-Type': 'application/vnd.mapbox-vector-tile',
                'Cache-Control': CACHE_CONTROL,
            },
        });
        waitUntil(caches.default.put(cacheKey, res.clone()));
        return res;
    },
);

export default map;

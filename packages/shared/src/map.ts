import * as z from 'zod';

// The basemap (DESIGN.md, Maps): one Protomaps file, a build of OpenStreetMap
// data for North and Central America, named by its date, in R2. The date is part of every tile's address, so
// a tile never changes and can be cached for good.

/** The build the web app shows. Upload `<build>.pmtiles` before changing it. */
export const BASEMAP_BUILD = '20261222';

/** The build's most detailed level; the map scales it up beyond that. */
export const BASEMAP_MAX_ZOOM = 15;

const coordinate = z
    .string()
    .regex(/^\d{1,5}$/)
    .transform(Number);

/** The path of `GET /map/:build/:z/:x/:y`: a tile that can exist. */
export const mapTileSchema = z
    .object({
        build: z.string().regex(/^\d{8}$/),
        z: coordinate.pipe(z.number().max(BASEMAP_MAX_ZOOM)),
        x: coordinate,
        y: coordinate,
    })
    .refine((tile) => tile.x < 2 ** tile.z && tile.y < 2 ** tile.z);

export type MapTile = z.output<typeof mapTileSchema>;

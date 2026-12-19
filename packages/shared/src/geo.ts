import * as z from 'zod';

// Decimal degrees (WGS 84), as the browser's Geolocation API and map pins give
// them. zod's number() already rejects NaN and Infinity.
export const latitudeSchema = z.number().min(-90).max(90);

export const longitudeSchema = z.number().min(-180).max(180);

/** A map pin. Stored as separate `lat` and `lng` columns, indexed for nearby box queries. */
export const coordinatesSchema = z.object({
    lat: latitudeSchema,
    lng: longitudeSchema,
});

export type Coordinates = z.infer<typeof coordinatesSchema>;

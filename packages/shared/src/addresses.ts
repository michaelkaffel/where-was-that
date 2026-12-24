import * as z from 'zod';
import { latitudeSchema, longitudeSchema } from './geo';
import { addressTextSchema } from './places';

// Finding a place by name or address (DESIGN.md, Places and notes). The API
// asks the geocoder, so its key stays on the server.

/** Fewer letters than this match too much to be worth asking about. */
export const ADDRESS_SEARCH_MIN_LENGTH = 3;

/** Query of `GET /addresses/search`. */
export const addressSearchSchema = z.object({
    q: z.string().trim().min(ADDRESS_SEARCH_MIN_LENGTH).max(200),
});

/** Query of `GET /addresses/at`, whose numbers arrive as text. */
export const addressAtSchema = z.object({
    lat: z.string().min(1).transform(Number).pipe(latitudeSchema),
    lng: z.string().min(1).transform(Number).pipe(longitudeSchema),
});

export const addressMatchSchema = z.object({
    /** The place's name, or its street address. */
    title: z.string().min(1),
    /** Where that is, to tell matches with one name apart; may be empty. */
    detail: z.string(),
    /** Both together, as saved with a place. */
    addressText: addressTextSchema,
    lat: latitudeSchema,
    lng: longitudeSchema,
});

export type AddressMatch = z.infer<typeof addressMatchSchema>;

export const addressMatchesSchema = z.object({
    matches: z.array(addressMatchSchema),
});

export type AddressMatches = z.infer<typeof addressMatchesSchema>;

/** The address at a point, or null where there isn't one, as at sea. */
export const addressAtPointSchema = z.object({
    addressText: addressTextSchema.nullable(),
});

export type AddressAtPoint = z.infer<typeof addressAtPointSchema>;

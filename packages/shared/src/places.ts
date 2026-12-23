import * as z from 'zod';
import { latitudeSchema, longitudeSchema } from './geo';
import { idSchema, userIdSchema } from './ids';
import { calendarDateSchema, timestampSchema } from './time';

export const placeTitleSchema = z.string().trim().min(1).max(100);

/** Optional: an empty description is allowed, so a capture with no signal stays quick. */
export const placeDescriptionSchema = z.string().trim().max(5000);

export const addressTextSchema = z.string().trim().min(1).max(300);

/**
 * The R2 key of a place's photo. The key format (and how the thumbnail is
 * found from it), and the check that a key belongs to its uploader, come with
 * the presigned upload in build step 5.
 */
export const imageKeySchema = z.string().min(1).max(200);

/** A place as the API returns it, to its owner. What a friend sees is defined with sharing. */
export const placeSchema = z.object({
    id: idSchema,
    ownerId: userIdSchema,
    categoryId: idSchema,
    title: placeTitleSchema,
    description: placeDescriptionSchema,
    lat: latitudeSchema,
    lng: longitudeSchema,
    /** Null until it's entered, or filled in by reverse geocoding after an offline capture syncs. */
    addressText: addressTextSchema.nullable(),
    visitedOn: calendarDateSchema,
    /** Null when the place has no photo. */
    imageKey: imageKeySchema.nullable(),
    /** The requesting user's own favorite flag (favorites are per user). */
    isFavorite: z.boolean(),
    /** Part of the demo's sample data. */
    isSample: z.boolean(),
    /** Set on a saved copy of a friend's place; null once the original is deleted. */
    copiedFromPlaceId: idSchema.nullable(),
    /** When the device captured the place, which can be long before it synced. */
    capturedAt: timestampSchema,
    /** When the API received it. */
    createdAt: timestampSchema,
});

export type Place = z.infer<typeof placeSchema>;

/** Answer of `GET /places`: all of the user's own, the latest added first. */
export const placeListSchema = z.object({ places: z.array(placeSchema) });

export type PlaceList = z.infer<typeof placeListSchema>;

/** Enough of a place to name and link it, in activity and notifications. */
export const placeSummarySchema = placeSchema.pick({ id: true, title: true });

export type PlaceSummary = z.infer<typeof placeSummarySchema>;

/**
 * Body of `POST /places`. The device always makes the id, online or offline,
 * so there is one code path, and a retried sync sends the same id for the API
 * to ignore (DESIGN.md, Offline capture and sync).
 */
export const createPlaceSchema = z.object({
    id: idSchema,
    categoryId: idSchema,
    title: placeTitleSchema,
    description: placeDescriptionSchema.default(''),
    lat: latitudeSchema,
    lng: longitudeSchema,
    addressText: addressTextSchema.nullable().default(null),
    visitedOn: calendarDateSchema,
    imageKey: imageKeySchema.nullable().default(null),
    capturedAt: timestampSchema,
});

/** What the web app sends: fields with defaults may be left out. */
export type CreatePlaceInput = z.input<typeof createPlaceSchema>;
/** What the API works with after parsing, defaults filled in. */
export type CreatePlace = z.output<typeof createPlaceSchema>;

/**
 * Body of `PATCH /places/:id`: any of the editable fields, at least one. Edits
 * need a connection. `null` clears the address or removes the photo.
 */
export const updatePlaceSchema = z
    .object({
        categoryId: idSchema,
        title: placeTitleSchema,
        description: placeDescriptionSchema,
        lat: latitudeSchema,
        lng: longitudeSchema,
        addressText: addressTextSchema.nullable(),
        visitedOn: calendarDateSchema,
        imageKey: imageKeySchema.nullable(),
    })
    .partial()
    .refine((update) => Object.keys(update).length > 0, {
        message: 'Nothing to update',
    })
    .refine(
        (update) => (update.lat === undefined) === (update.lng === undefined),
        {
            message: 'Move a pin by sending lat and lng together',
        },
    );

export type UpdatePlace = z.infer<typeof updatePlaceSchema>;

/** Body of `PUT /places/:id/favorite`. */
export const setFavoriteSchema = z.object({
    isFavorite: z.boolean(),
});

export type SetFavorite = z.infer<typeof setFavoriteSchema>;

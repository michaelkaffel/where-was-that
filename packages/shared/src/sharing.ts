import * as z from 'zod';
import { categoryNameSchema } from './categories';
import { latitudeSchema, longitudeSchema } from './geo';
import { idSchema, userIdSchema } from './ids';
import { noteSchema } from './notes';
import {
    imageKeySchema,
    placeDescriptionSchema,
    placeTitleSchema,
} from './places';
import { calendarDateSchema, timestampSchema } from './time';
import { userSummarySchema } from './users';

// View-only sharing with individual friends (DESIGN.md, Friends and sharing).
// Only accepted friends can be shared with; the API checks that, and deletes
// the shares when a friendship ends.

/** One friend a place is shared with, as the owner sets it. */
const shareTargetSchema = z.object({
    userId: userIdSchema,
    /** Whether the friend also sees the owner's notes. */
    includeNotes: z.boolean(),
});

/**
 * Body of `PUT /places/:id/shares`: the full list of friends the place is
 * shared with. Anyone left out loses access; an empty list makes it private.
 */
export const setPlaceSharesSchema = z.object({
    shares: z
        .array(shareTargetSchema)
        .max(500)
        .refine(
            (shares) =>
                new Set(shares.map((share) => share.userId)).size ===
                shares.length,
            {
                message: 'Each friend can appear once',
            },
        ),
});

export type SetPlaceShares = z.infer<typeof setPlaceSharesSchema>;

/** Who a place is shared with, as its owner sees it. */
export const placeShareSchema = z.object({
    user: userSummarySchema,
    includeNotes: z.boolean(),
    sharedAt: timestampSchema,
});

export type PlaceShare = z.infer<typeof placeShareSchema>;

/** Response of `GET` and `PUT /places/:id/shares`, by name. */
export const placeShareListSchema = z.object({
    shares: z.array(placeShareSchema),
});

export type PlaceShareList = z.infer<typeof placeShareListSchema>;

/**
 * A place as a friend sees it, in "Shared with me" and on the friend's page:
 * exactly the fields DESIGN.md's "What a friend sees" lists, and no more.
 */
export const sharedPlaceSchema = z.object({
    id: idSchema,
    owner: userSummarySchema,
    /** The owner's category name: the friend has no access to the category itself. */
    categoryName: categoryNameSchema,
    title: placeTitleSchema,
    description: placeDescriptionSchema,
    lat: latitudeSchema,
    lng: longitudeSchema,
    visitedOn: calendarDateSchema,
    imageKey: imageKeySchema.nullable(),
    /** The viewer's own favorite flag. */
    isFavorite: z.boolean(),
    /** The owner's notes, or null when the owner didn't include them. */
    notes: z.array(noteSchema).nullable(),
    sharedAt: timestampSchema,
});

export type SharedPlace = z.infer<typeof sharedPlaceSchema>;

/** Response of `GET /shared`, the latest shared first. */
export const sharedPlaceListSchema = z.object({
    places: z.array(sharedPlaceSchema),
});

export type SharedPlaceList = z.infer<typeof sharedPlaceListSchema>;

/**
 * Body of `POST /shared/:placeId/copy`: save a copy into one of my categories.
 * Like every place, the copy's id is made on the device. The copy is the
 * user's own, and counts toward their plan's place limit.
 */
export const copySharedPlaceSchema = z.object({
    id: idSchema,
    categoryId: idSchema,
    /** Whether to also take the original out of "Shared with me". */
    removeShared: z.boolean().default(false),
});

export type CopySharedPlace = z.infer<typeof copySharedPlaceSchema>;

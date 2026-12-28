import {
    avatarKeySchema,
    calendarDateSchema,
    categoryNameSchema,
    displayNameSchema,
    idSchema,
    imageKeySchema,
    latitudeSchema,
    longitudeSchema,
    noteBodySchema,
    placeDescriptionSchema,
    placeTitleSchema,
    userIdSchema,
    usernameSchema,
} from '@wwt/shared';
import * as z from 'zod';

// The shape of an account the app comes with: the welcome friend
// (../welcome/content.ts) and the demo's friends (../demo/content.ts).
// Merging a change to one is all it takes: each deploy seeds them.
//
// Ids are fixed for good: a changed id is a different place, and everyone's
// share of the old one goes with it. Photos are files the web app serves,
// apps/web/public/<imageKey>/{display,thumbnail}.webp; browsers keep them for
// a year, so a new photo needs a new key. Only use photos that are free to
// publish, and note where each came from.

/** Files under here ship with the app instead of being in R2. */
const seedKey = z.string().startsWith('seed/');

export const seedPlaceSchema = z.object({
    id: idSchema,
    /** Made if the account doesn't have it yet. */
    category: categoryNameSchema,
    title: placeTitleSchema,
    description: placeDescriptionSchema,
    lat: latitudeSchema,
    lng: longitudeSchema,
    visitedOn: calendarDateSchema,
    imageKey: seedKey.pipe(imageKeySchema),
    notes: z.array(
        z.object({
            id: idSchema,
            body: noteBodySchema,
            writtenOn: calendarDateSchema,
        }),
    ),
});

export const seedAccountSchema = z.object({
    id: userIdSchema,
    /** Undeliverable by design (RFC 2606), so nobody can take it over by email. */
    email: z.string().endsWith('@where-was-that.invalid').lowercase(),
    displayName: displayNameSchema,
    username: usernameSchema,
    /** apps/web/public/<avatarKey>.webp, or null for initials. */
    avatarKey: seedKey.pipe(avatarKeySchema).nullable(),
    // A sign-up binds six values a place, of the 100 D1 allows a query.
    places: z.array(seedPlaceSchema).max(12),
});

export type SeedAccount = z.infer<typeof seedAccountSchema>;

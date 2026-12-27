import {
    type CreatePlace,
    newId,
    type Place,
    type UpdatePlace,
} from '@wwt/shared';
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm';
import type { Db } from './index';
import { activityEvents, placeFavorites, places } from './schema';

// Place queries for the owner (DESIGN.md, Places and notes). Every one
// filters by owner: D1 has no row-level security, so this is the access
// check. What a friend sees comes with sharing.

const owned = (ownerId: string, id: string) =>
    and(eq(places.ownerId, ownerId), eq(places.id, id));

/** The owner's places in the shared Place shape, their favorites marked. */
const selectPlaces = (db: Db, ownerId: string) =>
    db
        .select({
            id: places.id,
            ownerId: places.ownerId,
            categoryId: places.categoryId,
            title: places.title,
            description: places.description,
            lat: places.lat,
            lng: places.lng,
            addressText: places.addressText,
            visitedOn: places.visitedOn,
            imageKey: places.imageKey,
            isFavorite: sql`${isNotNull(placeFavorites.placeId)}`.mapWith(
                Boolean,
            ),
            isSample: places.isSample,
            copiedFromPlaceId: places.copiedFromPlaceId,
            capturedAt: places.capturedAt,
            createdAt: places.createdAt,
        })
        .from(places)
        .leftJoin(
            placeFavorites,
            and(
                eq(placeFavorites.placeId, places.id),
                eq(placeFavorites.userId, ownerId),
            ),
        );

/** All of a user's places, the latest added first. */
export const listPlaces = (db: Db, ownerId: string): Promise<Place[]> =>
    selectPlaces(db, ownerId)
        .where(eq(places.ownerId, ownerId))
        .orderBy(desc(places.createdAt), desc(places.id));

export const findPlace = async (
    db: Db,
    ownerId: string,
    id: string,
): Promise<Place | undefined> => {
    const [place] = await selectPlaces(db, ownerId).where(owned(ownerId, id));
    return place;
};

/** Adds a place and its activity event, both or neither. */
export const insertPlace = async (
    db: Db,
    ownerId: string,
    place: CreatePlace & Partial<Pick<Place, 'imageKey' | 'copiedFromPlaceId'>>,
): Promise<void> => {
    await db.batch([
        db.insert(places).values({ ...place, ownerId }),
        db.insert(activityEvents).values({
            id: newId(),
            actorId: ownerId,
            type: 'place_added',
            placeId: place.id,
        }),
    ]);
};

export const updatePlace = async (
    db: Db,
    ownerId: string,
    id: string,
    changes: UpdatePlace,
): Promise<void> => {
    await db.update(places).set(changes).where(owned(ownerId, id));
};

export const setImageKey = async (
    db: Db,
    ownerId: string,
    id: string,
    imageKey: string | null,
): Promise<void> => {
    await db.update(places).set({ imageKey }).where(owned(ownerId, id));
};

/**
 * Deletes a place, and through the tables' cascades its notes, favorites,
 * shares and events. Returns its photo's key, for deleting that too, or
 * undefined when there was no such place.
 */
export const deletePlace = async (
    db: Db,
    ownerId: string,
    id: string,
): Promise<{ imageKey: string | null } | undefined> => {
    const [deleted] = await db
        .delete(places)
        .where(owned(ownerId, id))
        .returning({ imageKey: places.imageKey });
    return deleted;
};

/** Stars or unstars a place; either twice is the same as once. */
export const setFavorite = async (
    db: Db,
    userId: string,
    placeId: string,
    isFavorite: boolean,
): Promise<void> => {
    if (isFavorite) {
        await db
            .insert(placeFavorites)
            .values({ userId, placeId })
            .onConflictDoNothing();
        return;
    }
    await db
        .delete(placeFavorites)
        .where(
            and(
                eq(placeFavorites.userId, userId),
                eq(placeFavorites.placeId, placeId),
            ),
        );
};

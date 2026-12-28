import { newId, nextCategoryColor } from '@wwt/shared';
import { and, eq } from 'drizzle-orm';
import type { Db } from '.';
import {
    DEMO_CATEGORY,
    demoFriends,
    demoPlaces,
    demoRequester,
} from '../demo/content';
import { listCategories } from './categories';
import { notify } from './notifications';
import {
    categories,
    friendRequests,
    notes,
    placeFavorites,
    places,
    users,
} from './schema';
import { befriendSystemAccount } from './welcome';

// What a new demo starts with (DESIGN.md, Demo mode), and who has one.

/** Noon in UTC, which is the same day all over the Americas. */
const noon = (day: string) => `${day}T12:00:00.000Z`;

export const isDemo = async (db: Db, userId: string): Promise<boolean> => {
    const [user] = await db
        .select({ isDemo: users.isDemo })
        .from(users)
        .where(eq(users.id, userId));
    return user?.isDemo === true;
};

/**
 * The visitor's own copy of the sample places, with their notes. They count
 * as added on the day of the visit, so the latest trip is the latest place,
 * and write no activity, which would bury the friends' in the feed.
 */
const addPlaces = async (db: Db, userId: string): Promise<void> => {
    const defaults = await listCategories(db, userId);
    const custom = {
        id: newId(),
        ownerId: userId,
        name: DEMO_CATEGORY,
        color: nextCategoryColor(defaults.map(({ color }) => color)),
        sortOrder: defaults.length,
    };
    const categoryIds = new Map(
        [...defaults, custom].map(({ id, name }) => [name, id]),
    );
    await db.batch([
        db.insert(categories).values(custom),
        // One statement each: a query takes at most 100 values.
        ...demoPlaces.flatMap(
            ({ category, notes: written, isFavorite, ...place }) => {
                const id = newId();
                const categoryId = categoryIds.get(category);
                if (categoryId === undefined) {
                    throw new Error(`No category ${category} for the demo`);
                }
                const addedAt = noon(place.visitedOn);
                return [
                    db.insert(places).values({
                        ...place,
                        id,
                        ownerId: userId,
                        categoryId,
                        isSample: true,
                        capturedAt: addedAt,
                        createdAt: addedAt,
                    }),
                    ...written.map(({ body, writtenOn }) =>
                        db.insert(notes).values({
                            id: newId(),
                            placeId: id,
                            authorId: userId,
                            body,
                            capturedAt: noon(writtenOn),
                            createdAt: noon(writtenOn),
                        }),
                    ),
                    ...(isFavorite
                        ? [
                              db
                                  .insert(placeFavorites)
                                  .values({ userId, placeId: id }),
                          ]
                        : []),
                ];
            },
        ),
    ]);
};

/** The request waiting for an answer; none where its sender isn't seeded. */
const addRequest = async (
    db: Db,
    userId: string,
    username: string,
): Promise<void> => {
    const [sender] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, demoRequester.id), eq(users.isSystem, true)));
    if (sender === undefined) return;
    await db.batch([
        db.insert(friendRequests).values({
            id: newId(),
            senderId: sender.id,
            sentTo: username,
            recipientId: userId,
        }),
        notify(db, userId, 'friend_request', sender.id),
    ]);
};

/**
 * Fills a new demo account. The welcome friend is added at its creation, as
 * for everyone (apps/api/src/auth).
 */
export const addDemoContent = async (
    db: Db,
    userId: string,
    username: string,
): Promise<void> => {
    await addPlaces(db, userId);
    for (const { id } of demoFriends) {
        await befriendSystemAccount(db, userId, id);
    }
    await addRequest(db, userId, username);
};

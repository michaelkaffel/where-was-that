import { newId, nextCategoryColor } from '@wwt/shared';
import {
    and,
    asc,
    eq,
    gt,
    inArray,
    isNotNull,
    lte,
    notExists,
    sql,
} from 'drizzle-orm';
import type { Db } from '.';
import {
    DEMO_CATEGORY,
    demoAccounts,
    demoFriends,
    demoPlaces,
    demoRequester,
} from '../demo/content';
import { listCategories } from './categories';
import { cutTies } from './friends';
import { notify } from './notifications';
import {
    accounts,
    categories,
    friendRequests,
    notes,
    placeFavorites,
    places,
    sessions,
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

const isExpired = () =>
    and(
        eq(users.isDemo, true),
        lte(users.demoExpiresAt, new Date().toISOString()),
    );

/** A demo that hasn't ended. */
const isRunning = (userId: string) =>
    and(
        eq(users.id, userId),
        eq(users.isDemo, true),
        gt(users.demoExpiresAt, new Date().toISOString()),
    );

export const findDemo = async (db: Db, userId: string) => {
    const [demo] = await db
        .select({
            id: users.id,
            displayName: users.displayName,
            username: users.username,
            createdAt: users.createdAt,
        })
        .from(users)
        .where(isRunning(userId));
    return demo ?? null;
};

/**
 * Keeps a running demo from ending before `until`; it never ends sooner for
 * it. False if it has already ended, when its files may be half deleted.
 */
export const holdDemo = async (
    db: Db,
    userId: string,
    until: Date,
): Promise<boolean> => {
    const held = await db
        .update(users)
        .set({
            demoExpiresAt: sql`max(${users.demoExpiresAt}, ${until.toISOString()})`,
        })
        .where(isRunning(userId))
        .returning({ id: users.id });
    return held.length > 0;
};

/**
 * Turns a demo into a real account on the free plan (DESIGN.md, Demo mode,
 * Keeping a demo). What the visitor added stays; the sample places, the demo
 * friends and all they shared go. All of it or none, since it's one batch.
 * Returns the photos of the places that went.
 */
export const convertDemo = async (
    db: Db,
    userId: string,
    {
        email,
        name,
        username,
        passwordHash,
    }: {
        email: string;
        name: string;
        username: string;
        passwordHash: string | null;
    },
): Promise<(string | null)[]> => {
    const friendIds = demoAccounts.map(({ id }) => id);
    const isTheirSample = and(
        eq(places.ownerId, userId),
        eq(places.isSample, true),
    );
    const photos = await db
        .select({ imageKey: places.imageKey })
        .from(places)
        .where(and(isTheirSample, isNotNull(places.imageKey)));
    await db.batch([
        // Their notes, favorites, shares and events go with them.
        db.delete(places).where(isTheirSample),
        // The sample category too, unless the visitor made it theirs.
        db.delete(categories).where(
            and(
                eq(categories.ownerId, userId),
                eq(categories.name, DEMO_CATEGORY),
                notExists(
                    db
                        .select({ one: sql`1` })
                        .from(places)
                        .where(eq(places.categoryId, categories.id)),
                ),
            ),
        ),
        db
            .delete(placeFavorites)
            .where(
                and(
                    eq(placeFavorites.userId, userId),
                    inArray(
                        placeFavorites.placeId,
                        db
                            .select({ id: places.id })
                            .from(places)
                            .where(inArray(places.ownerId, friendIds)),
                    ),
                ),
            ),
        ...friendIds.flatMap((id) => cutTies(db, userId, id)),
        // A demo's own requests never reached anyone.
        db.delete(friendRequests).where(eq(friendRequests.senderId, userId)),
        // Signed out everywhere: the new account gets a session of its own.
        db.delete(sessions).where(eq(sessions.userId, userId)),
        ...(passwordHash === null
            ? []
            : [
                  db.insert(accounts).values({
                      id: newId(),
                      userId,
                      providerId: 'credential',
                      accountId: userId,
                      password: passwordHash,
                  }),
              ]),
        db
            .update(users)
            .set({
                email,
                emailVerified: true,
                displayName: name,
                username,
                plan: 'free',
                isDemo: false,
                demoExpiresAt: null,
                updatedAt: new Date().toISOString(),
            })
            .where(eq(users.id, userId)),
    ]);
    return photos.map(({ imageKey }) => imageKey);
};

/** Demos past their end, the oldest first. */
export const listExpiredDemos = async (
    db: Db,
    limit: number,
): Promise<string[]> => {
    const rows = await db
        .select({ id: users.id })
        .from(users)
        .where(isExpired())
        .orderBy(asc(users.demoExpiresAt))
        .limit(limit);
    return rows.map(({ id }) => id);
};

/** Deletes an account only if it's an expired demo, whatever its id. */
export const deleteExpiredDemo = async (
    db: Db,
    userId: string,
): Promise<void> => {
    await db.delete(users).where(and(eq(users.id, userId), isExpired()));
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

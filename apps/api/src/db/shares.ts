import {
    newId,
    type Note,
    type Place,
    type PlaceShare,
    type SetPlaceShares,
    type SharedPlace,
} from '@wwt/shared';
import {
    and,
    desc,
    eq,
    inArray,
    isNotNull,
    notInArray,
    or,
    type SQL,
    sql,
} from 'drizzle-orm';
import type { Db } from '.';
import { byName, listFriends, summary } from './friends';
import {
    activityEvents,
    categories,
    friendships,
    notes,
    notifications,
    placeFavorites,
    places,
    placeShares,
    users,
} from './schema';

// View-only sharing (DESIGN.md, Friends and sharing). The owner's queries
// expect a route that has checked the place is theirs; a friend's all start
// from the place_shares row that lets them see it.

/**
 * A list of ids as one bound value, since D1 takes at most 100 in a query and
 * a place can be shared with more people than that.
 */
const idList = (ids: string[]): SQL =>
    sql`(select value from json_each(${JSON.stringify(ids)}))`;

/** Who a place is shared with, by name. */
export const listShares = (db: Db, placeId: string): Promise<PlaceShare[]> =>
    db
        .select({
            user: summary,
            includeNotes: placeShares.includeNotes,
            sharedAt: placeShares.sharedAt,
        })
        .from(placeShares)
        .innerJoin(users, eq(users.id, placeShares.sharedWithUserId))
        .where(eq(placeShares.placeId, placeId))
        .orderBy(...byName);

/**
 * Shares the place with exactly these friends, telling the ones it's new to.
 * Changes nothing and returns false if any of them isn't a friend to share
 * with.
 */
export const setShares = async (
    db: Db,
    ownerId: string,
    placeId: string,
    shares: SetPlaceShares['shares'],
): Promise<boolean> => {
    const [friends, current] = await Promise.all([
        listFriends(db, ownerId),
        listShares(db, placeId),
    ]);
    // Nobody would see what's shared with the welcome friend.
    const friendIds = new Set(
        friends
            .filter(({ isWelcome }) => !isWelcome)
            .map(({ user }) => user.id),
    );
    if (!shares.every(({ userId }) => friendIds.has(userId))) return false;

    const had = new Set(current.map(({ user }) => user.id));
    const wanted = shares.map(({ userId }) => userId);
    const kept = wanted.filter((id) => had.has(id));
    const added = wanted.filter((id) => !had.has(id));
    const withNotes = shares
        .filter(({ includeNotes }) => includeNotes)
        .map(({ userId }) => userId);
    // An id for each new notification, by who it's for.
    const noticeIds = JSON.stringify(
        Object.fromEntries(added.map((id) => [id, newId()])),
    );
    // The same on the shares and the event, so the activity feed can show the
    // event only to the friends it was about.
    const now = new Date().toISOString();
    const friendId = sql<string>`case when ${friendships.userLowId} = ${ownerId} then ${friendships.userHighId} else ${friendships.userLowId} end`;

    await db.batch([
        db
            .delete(placeShares)
            .where(
                and(
                    eq(placeShares.placeId, placeId),
                    notInArray(placeShares.sharedWithUserId, idList(wanted)),
                ),
            ),
        // Read from the friendships, so one that ended since the check above
        // can't leave a share behind.
        db
            .insert(placeShares)
            .select(
                db
                    .select({
                        placeId: sql<string>`${placeId}`.as('place_id'),
                        sharedWithUserId: friendId.as('shared_with_user_id'),
                        includeNotes:
                            sql<boolean>`${friendId} in ${idList(withNotes)}`.as(
                                'include_notes',
                            ),
                        sharedAt: sql<string>`${now}`.as('shared_at'),
                    })
                    .from(friendships)
                    .where(
                        and(
                            eq(friendships.status, 'accepted'),
                            or(
                                eq(friendships.userLowId, ownerId),
                                eq(friendships.userHighId, ownerId),
                            ),
                            inArray(friendId, idList(wanted)),
                        ),
                    ),
            )
            .onConflictDoUpdate({
                target: [placeShares.placeId, placeShares.sharedWithUserId],
                set: { includeNotes: sql`excluded.include_notes` },
            }),
        db
            .delete(notifications)
            .where(
                and(
                    eq(notifications.placeId, placeId),
                    notInArray(notifications.userId, idList(kept)),
                ),
            ),
        db.insert(notifications).select(
            db
                .select({
                    id: sql<string>`(select value from json_each(${noticeIds}) where key = ${placeShares.sharedWithUserId})`.as(
                        'id',
                    ),
                    userId: placeShares.sharedWithUserId,
                    type: sql<'place_shared'>`'place_shared'`.as('type'),
                    actorId: sql<string>`${ownerId}`.as('actor_id'),
                    placeId: placeShares.placeId,
                    readAt: sql<null>`null`.as('read_at'),
                    createdAt: sql<string>`${now}`.as('created_at'),
                })
                .from(placeShares)
                .where(
                    and(
                        eq(placeShares.placeId, placeId),
                        inArray(placeShares.sharedWithUserId, idList(added)),
                    ),
                ),
        ),
        ...(added.length === 0
            ? []
            : [
                  db.insert(activityEvents).values({
                      id: newId(),
                      actorId: ownerId,
                      type: 'place_shared',
                      placeId,
                      createdAt: now,
                  }),
              ]),
    ]);
    return true;
};

/**
 * Takes a place out of what's shared with the user, at their own wish.
 * Returns whether it was there.
 */
export const removeShared = async (
    db: Db,
    userId: string,
    placeId: string,
): Promise<boolean> => {
    const [removed] = await db.batch([
        db
            .delete(placeShares)
            .where(and(isSharedWith(userId), eq(placeShares.placeId, placeId)))
            .returning({ placeId: placeShares.placeId }),
        db
            .delete(notifications)
            .where(
                and(
                    eq(notifications.userId, userId),
                    eq(notifications.placeId, placeId),
                ),
            ),
    ]);
    return removed.length > 0;
};

const isSharedWith = (userId: string) =>
    eq(placeShares.sharedWithUserId, userId);

/** Everything shared with the user, the latest shared first. */
export const listShared = async (
    db: Db,
    userId: string,
): Promise<SharedPlace[]> => {
    const [rows, shown] = await Promise.all([
        db
            .select({
                id: places.id,
                owner: summary,
                categoryName: categories.name,
                title: places.title,
                description: places.description,
                lat: places.lat,
                lng: places.lng,
                visitedOn: places.visitedOn,
                imageKey: places.imageKey,
                isFavorite: sql`${isNotNull(placeFavorites.placeId)}`.mapWith(
                    Boolean,
                ),
                includeNotes: placeShares.includeNotes,
                sharedAt: placeShares.sharedAt,
            })
            .from(placeShares)
            .innerJoin(places, eq(places.id, placeShares.placeId))
            .innerJoin(users, eq(users.id, places.ownerId))
            .innerJoin(categories, eq(categories.id, places.categoryId))
            .leftJoin(
                placeFavorites,
                and(
                    eq(placeFavorites.placeId, places.id),
                    eq(placeFavorites.userId, userId),
                ),
            )
            .where(isSharedWith(userId))
            .orderBy(desc(placeShares.sharedAt), desc(places.id)),
        db
            .select({ note: notes })
            .from(notes)
            .innerJoin(placeShares, eq(placeShares.placeId, notes.placeId))
            .where(
                and(isSharedWith(userId), eq(placeShares.includeNotes, true)),
            )
            .orderBy(desc(notes.capturedAt), desc(notes.id)),
    ]);
    const notesOf = new Map<string, Note[]>();
    for (const { note } of shown) {
        const list = notesOf.get(note.placeId);
        if (list === undefined) notesOf.set(note.placeId, [note]);
        else list.push(note);
    }
    return rows.map(({ includeNotes, ...place }) => ({
        ...place,
        notes: includeNotes ? (notesOf.get(place.id) ?? []) : null,
    }));
};

/**
 * A place shared with the user, or undefined if it isn't: only what a friend
 * may see, without the notes.
 */
export const findShared = async (
    db: Db,
    userId: string,
    placeId: string,
): Promise<
    | Pick<
          Place,
          'title' | 'description' | 'lat' | 'lng' | 'visitedOn' | 'imageKey'
      >
    | undefined
> => {
    const [place] = await db
        .select({
            title: places.title,
            description: places.description,
            lat: places.lat,
            lng: places.lng,
            visitedOn: places.visitedOn,
            imageKey: places.imageKey,
        })
        .from(placeShares)
        .innerJoin(places, eq(places.id, placeShares.placeId))
        .where(and(isSharedWith(userId), eq(placeShares.placeId, placeId)));
    return place;
};

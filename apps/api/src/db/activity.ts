import {
    type ActivityEvent,
    type ActivityFilter,
    type ActivityPage,
    type ActivityQuery,
    newId,
    type PlaceSummary,
    type UserSummary,
} from '@wwt/shared';
import { and, desc, eq, inArray, lt, ne, or, sql } from 'drizzle-orm';
import { alias, unionAll } from 'drizzle-orm/sqlite-core';
import type { Db } from '.';
import { notify } from './notifications';
import { activityEvents, places, placeShares, users } from './schema';

// The dashboard's activity feed (DESIGN.md, Dashboard). Places and shares
// write their own events, in the batch that makes them.

/** Once `userId` accepts: tells the other person, and records it for both. */
export const announceFriendship = (db: Db, userId: string, otherId: string) =>
    db.batch([
        notify(db, otherId, 'friend_accepted', userId),
        db.insert(activityEvents).values({
            id: newId(),
            actorId: userId,
            type: 'friend_accepted',
            friendId: otherId,
        }),
    ]);

/** Once a friendship ends, or either blocks the other. */
export const deleteFriendEventsBetween = (db: Db, a: string, b: string) =>
    db
        .delete(activityEvents)
        .where(
            and(
                eq(activityEvents.type, 'friend_accepted'),
                or(
                    and(
                        eq(activityEvents.actorId, a),
                        eq(activityEvents.friendId, b),
                    ),
                    and(
                        eq(activityEvents.actorId, b),
                        eq(activityEvents.friendId, a),
                    ),
                ),
            ),
        );

/**
 * The events a user may see. This is the access check: their own, someone
 * accepting them as a friend, and shares that are still theirs to see. A
 * friend adding a place isn't one, since sharing it says so.
 */
const visibleIds = (db: Db, userId: string, filter: ActivityFilter) => {
    const mine = db
        .select({ id: activityEvents.id })
        .from(activityEvents)
        .where(eq(activityEvents.actorId, userId));
    const accepted = db
        .select({ id: activityEvents.id })
        .from(activityEvents)
        .where(eq(activityEvents.friendId, userId));
    const shared = db
        .select({ id: activityEvents.id })
        .from(placeShares)
        .innerJoin(
            activityEvents,
            and(
                eq(activityEvents.placeId, placeShares.placeId),
                eq(activityEvents.type, 'place_shared'),
                // Later shares of the same place were with someone else.
                eq(activityEvents.createdAt, placeShares.sharedAt),
                ne(activityEvents.actorId, userId),
            ),
        )
        .where(eq(placeShares.sharedWithUserId, userId));
    // Apart, so each uses its own index.
    switch (filter) {
        case 'mine':
            return mine;
        case 'friends':
            return unionAll(accepted, shared);
        case 'all':
            return unionAll(mine, accepted, shared);
    }
};

const toEvent = ({
    id,
    type,
    actor,
    place,
    friend,
    createdAt,
}: {
    id: string;
    type: ActivityEvent['type'];
    actor: UserSummary;
    place: PlaceSummary | null;
    friend: UserSummary | null;
    createdAt: string;
}): ActivityEvent => {
    const base = { id, actor, createdAt };
    // The database keeps each type with what it's about.
    if (type === 'friend_accepted') {
        if (friend === null) throw new Error('A new friend, but not who');
        return { ...base, type, friend };
    }
    if (place === null) throw new Error('A place event, but not which');
    return { ...base, type, place };
};

const friends = alias(users, 'friends');

/** A page of the user's feed, the latest first. */
export const listActivity = async (
    db: Db,
    userId: string,
    { filter, before, limit }: ActivityQuery,
): Promise<ActivityPage> => {
    const joinedAt = db
        .select({ createdAt: users.createdAt })
        .from(users)
        .where(eq(users.id, userId));
    const rows = await db
        .select({
            id: activityEvents.id,
            type: activityEvents.type,
            actor: {
                id: users.id,
                username: users.username,
                displayName: users.displayName,
                avatarKey: users.avatarKey,
            },
            place: { id: places.id, title: places.title },
            friend: {
                id: friends.id,
                username: friends.username,
                displayName: friends.displayName,
                avatarKey: friends.avatarKey,
            },
            // The welcome friend first shared its places before most people
            // joined; it reached them when they did.
            createdAt: sql<string>`max(${activityEvents.createdAt}, ${joinedAt})`,
        })
        .from(activityEvents)
        .innerJoin(users, eq(users.id, activityEvents.actorId))
        .leftJoin(places, eq(places.id, activityEvents.placeId))
        .leftJoin(friends, eq(friends.id, activityEvents.friendId))
        .where(
            and(
                inArray(activityEvents.id, visibleIds(db, userId, filter)),
                // Ids sort by when they were made.
                before === undefined
                    ? undefined
                    : lt(activityEvents.id, before),
            ),
        )
        .orderBy(desc(activityEvents.id))
        // One more, to know whether there's another page.
        .limit(limit + 1);
    const items = rows.slice(0, limit).map(toEvent);
    return {
        items,
        nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null,
    };
};

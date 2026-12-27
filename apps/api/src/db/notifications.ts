import {
    FRIEND_REQUEST_DAYS,
    newId,
    type Notification,
    type NotificationPage,
    type PageQuery,
} from '@wwt/shared';
import {
    and,
    count,
    desc,
    eq,
    gt,
    inArray,
    isNull,
    lt,
    ne,
    or,
} from 'drizzle-orm';
import type { Db } from '.';
import { notifications, places, users } from './schema';

// In-app notifications (DESIGN.md, Friends and sharing). Every read and change is
// for the signed-in user's own (`userId`).

/** Tells `userId` that `actorId` asked to be, or became, their friend. */
export const notify = (
    db: Db,
    userId: string,
    type: 'friend_request' | 'friend_accepted',
    actorId: string,
) => db.insert(notifications).values({ id: newId(), userId, type, actorId });

/** Once a request is answered, cancelled or sent again. */
export const clearRequestNotification = (
    db: Db,
    userId: string,
    actorId: string,
) =>
    db
        .delete(notifications)
        .where(
            and(
                eq(notifications.userId, userId),
                eq(notifications.actorId, actorId),
                eq(notifications.type, 'friend_request'),
            ),
        );

/** Once a friendship ends, or either blocks the other. */
export const deleteNotificationsBetween = (db: Db, a: string, b: string) =>
    db
        .delete(notifications)
        .where(
            or(
                and(eq(notifications.userId, a), eq(notifications.actorId, b)),
                and(eq(notifications.userId, b), eq(notifications.actorId, a)),
            ),
        );

/** The user's own, without requests too old to answer. */
const isCurrent = (userId: string) =>
    and(
        eq(notifications.userId, userId),
        or(
            ne(notifications.type, 'friend_request'),
            gt(
                notifications.createdAt,
                new Date(
                    Date.now() - FRIEND_REQUEST_DAYS * 24 * 60 * 60 * 1000,
                ).toISOString(),
            ),
        ),
    );

const toNotification = ({
    type,
    place,
    ...rest
}: {
    type: Notification['type'];
    place: { id: string; title: string } | null;
} & Omit<Notification, 'type' | 'place'>): Notification => {
    if (type !== 'place_shared') return { ...rest, type };
    // The database keeps the two together.
    if (place === null) throw new Error('A shared place, but not which');
    return { ...rest, type, place };
};

/** A page, the latest first, with how many are unread in all. */
export const listNotifications = async (
    db: Db,
    userId: string,
    { before, limit }: PageQuery,
): Promise<NotificationPage> => {
    // Not a batch(): D1 answers one with rows keyed by column name, so the
    // joined tables' ids would overwrite each other.
    const [rows, unread] = await Promise.all([
        db
            .select({
                id: notifications.id,
                type: notifications.type,
                actor: {
                    id: users.id,
                    username: users.username,
                    displayName: users.displayName,
                    avatarKey: users.avatarKey,
                },
                place: { id: places.id, title: places.title },
                readAt: notifications.readAt,
                createdAt: notifications.createdAt,
            })
            .from(notifications)
            .innerJoin(users, eq(users.id, notifications.actorId))
            .leftJoin(places, eq(places.id, notifications.placeId))
            .where(
                and(
                    isCurrent(userId),
                    // Ids sort by when they were made.
                    before === undefined
                        ? undefined
                        : lt(notifications.id, before),
                ),
            )
            .orderBy(desc(notifications.id))
            // One more, to know whether there's another page.
            .limit(limit + 1),
        db
            .select({ total: count() })
            .from(notifications)
            .where(and(isCurrent(userId), isNull(notifications.readAt))),
    ]);
    const items = rows.slice(0, limit).map(toNotification);
    return {
        items,
        nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null,
        unreadCount: unread[0]?.total ?? 0,
    };
};

/** Ids that aren't the user's are ignored. */
export const markRead = async (
    db: Db,
    userId: string,
    ids: string[],
): Promise<void> => {
    await db
        .update(notifications)
        .set({ readAt: new Date().toISOString() })
        .where(
            and(
                eq(notifications.userId, userId),
                inArray(notifications.id, ids),
                isNull(notifications.readAt),
            ),
        );
};

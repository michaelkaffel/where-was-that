import {
    type Friend,
    type FriendRequest,
    FRIEND_REQUEST_DAYS,
    newId,
    type SentRequest,
    type UserSummary,
} from '@wwt/shared';
import {
    and,
    count,
    desc,
    eq,
    gt,
    inArray,
    isNull,
    lte,
    ne,
    notExists,
    or,
    sql,
} from 'drizzle-orm';
import type { Db } from '.';
import { announceFriendship, deleteFriendEventsBetween } from './activity';
import {
    clearRequestNotification,
    deleteNotificationsBetween,
    notify,
} from './notifications';
import {
    friendRequests,
    friendships,
    places,
    placeShares,
    users,
} from './schema';
import { WELCOME_FRIEND_ID } from './system-ids';

// Friends, requests and blocks (DESIGN.md, Friends and sharing). Every query
// names the signed-in user (`userId`): D1 has no row-level security, so this
// is the access check.

const DAY_MS = 24 * 60 * 60 * 1000;

const daysAgo = (days: number) =>
    new Date(Date.now() - days * DAY_MS).toISOString();

/** A user as others see them: the shared UserSummary, never the email. */
export const summary = {
    id: users.id,
    username: users.username,
    displayName: users.displayName,
    avatarKey: users.avatarKey,
};

export const byName = [
    sql`lower(${users.displayName})`,
    users.username,
] as const;

/** The two as their friendships row orders them. */
export const pairOf = (a: string, b: string) =>
    a < b ? { userLowId: a, userHighId: b } : { userLowId: b, userHighId: a };

const isPair = (a: string, b: string) => {
    const { userLowId, userHighId } = pairOf(a, b);
    return and(
        eq(friendships.userLowId, userLowId),
        eq(friendships.userHighId, userHighId),
    );
};

/** Joins the other person in each of `userId`'s friendships rows. */
const isOtherOf = (userId: string) =>
    or(
        and(
            eq(friendships.userLowId, userId),
            eq(users.id, friendships.userHighId),
        ),
        and(
            eq(friendships.userHighId, userId),
            eq(users.id, friendships.userLowId),
        ),
    );

/** Neither cancelled nor too old. A declined one still looks live to its sender. */
const isLive = () =>
    and(
        isNull(friendRequests.cancelledAt),
        gt(friendRequests.createdAt, daysAgo(FRIEND_REQUEST_DAYS)),
    );

const isFromTo = (senderId: string, recipientId: string) =>
    and(
        eq(friendRequests.senderId, senderId),
        eq(friendRequests.recipientId, recipientId),
    );

const isBetween = (a: string, b: string) => or(isFromTo(a, b), isFromTo(b, a));

/** Deletes every request between the two, once they're friends. */
export const settleRequests = (db: Db, a: string, b: string) =>
    [
        db.delete(friendRequests).where(isBetween(a, b)),
        clearRequestNotification(db, a, b),
        clearRequestNotification(db, b, a),
    ] as const;

/** Deletes every share between the two, in both directions. */
const deleteSharesBetween = (db: Db, a: string, b: string) => {
    const sharedBy = (ownerId: string, withId: string) =>
        and(
            eq(placeShares.sharedWithUserId, withId),
            inArray(
                placeShares.placeId,
                db
                    .select({ id: places.id })
                    .from(places)
                    .where(eq(places.ownerId, ownerId)),
            ),
        );
    return db.delete(placeShares).where(or(sharedBy(a, b), sharedBy(b, a)));
};

export type Friendship = Pick<
    typeof friendships.$inferSelect,
    'status' | 'requestedBy'
>;

export const findFriendship = async (
    db: Db,
    userId: string,
    otherId: string,
): Promise<Friendship | undefined> => {
    const [row] = await db
        .select({
            status: friendships.status,
            requestedBy: friendships.requestedBy,
        })
        .from(friendships)
        .where(isPair(userId, otherId));
    return row;
};

export const listFriends = async (
    db: Db,
    userId: string,
): Promise<Friend[]> => {
    const rows = await db
        .select({
            user: summary,
            acceptedAt: friendships.acceptedAt,
        })
        .from(friendships)
        .innerJoin(users, isOtherOf(userId))
        .where(eq(friendships.status, 'accepted'))
        .orderBy(...byName);
    return rows.map(({ user, acceptedAt }) => {
        // The database sets it exactly when the status is accepted.
        if (acceptedAt === null) throw new Error('Accepted, but not when');
        return {
            user,
            friendsSince: acceptedAt,
            isWelcome: user.id === WELCOME_FRIEND_ID,
        };
    });
};

/** The people `userId` blocked; never who blocked them. */
export const listBlocked = (db: Db, userId: string): Promise<UserSummary[]> =>
    db
        .select(summary)
        .from(friendships)
        .innerJoin(users, isOtherOf(userId))
        .where(
            and(
                eq(friendships.status, 'blocked'),
                eq(friendships.requestedBy, userId),
            ),
        )
        .orderBy(...byName);

/**
 * Requests waiting for `userId`'s answer, the latest first. Someone may have
 * asked by username and by email: they're listed once.
 */
export const listIncoming = (
    db: Db,
    userId: string,
): Promise<FriendRequest[]> =>
    db
        .select({
            user: summary,
            sentAt: sql<string>`max(${friendRequests.createdAt})`.as('sent_at'),
        })
        .from(friendRequests)
        .innerJoin(users, eq(users.id, friendRequests.senderId))
        .where(
            and(
                eq(friendRequests.recipientId, userId),
                isNull(friendRequests.declinedAt),
                isLive(),
                // One sent at the very moment of a block or an accept.
                notExists(
                    db
                        .select({ one: sql`1` })
                        .from(friendships)
                        .where(
                            and(
                                eq(
                                    friendships.userLowId,
                                    sql`min(${users.id}, ${userId})`,
                                ),
                                eq(
                                    friendships.userHighId,
                                    sql`max(${users.id}, ${userId})`,
                                ),
                            ),
                        ),
                ),
            ),
        )
        .groupBy(users.id)
        .orderBy(desc(sql`sent_at`));

export const listSent = (db: Db, userId: string): Promise<SentRequest[]> =>
    db
        .select({
            id: friendRequests.id,
            to: friendRequests.sentTo,
            sentAt: friendRequests.createdAt,
        })
        .from(friendRequests)
        .where(and(eq(friendRequests.senderId, userId), isLive()))
        .orderBy(desc(friendRequests.createdAt), desc(friendRequests.id));

/** Requests sent in the last 24 hours, cancelled ones included. */
export const countSentToday = async (
    db: Db,
    userId: string,
): Promise<number> => {
    const [row] = await db
        .select({ total: count() })
        .from(friendRequests)
        .where(
            and(
                eq(friendRequests.senderId, userId),
                gt(friendRequests.createdAt, daysAgo(1)),
            ),
        );
    return row?.total ?? 0;
};

/**
 * Who a username or email belongs to, for a request from `userId`. An email
 * counts only once verified, so nobody can sign up with someone else's and
 * collect their requests. The welcome friend and demo accounts can't be found.
 */
export const findByUsernameOrEmail = async (
    db: Db,
    userId: string,
    to: string,
): Promise<string | undefined> => {
    const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(
            and(
                // A username can't contain an @.
                to.includes('@')
                    ? and(eq(users.email, to), eq(users.emailVerified, true))
                    : eq(users.username, to),
                eq(users.isSystem, false),
                eq(users.isDemo, false),
                ne(users.id, userId),
            ),
        );
    return user?.id;
};

/** Whether `to` is the user's own username or email. */
export const isOwnName = async (
    db: Db,
    userId: string,
    to: string,
): Promise<boolean> => {
    const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(
            and(
                eq(users.id, userId),
                or(eq(users.email, to), eq(users.username, to)),
            ),
        );
    return user !== undefined;
};

/**
 * Saves a request, clearing the sender's outdated ones, and tells whoever it
 * reaches, once however often they're asked. A live one to the same name
 * violates a unique index.
 */
export const insertRequest = async (
    db: Db,
    senderId: string,
    sentTo: string,
    recipientId: string | null,
): Promise<void> => {
    await db.batch([
        db
            .delete(friendRequests)
            .where(
                and(
                    eq(friendRequests.senderId, senderId),
                    lte(friendRequests.createdAt, daysAgo(FRIEND_REQUEST_DAYS)),
                ),
            ),
        db
            .insert(friendRequests)
            .values({ id: newId(), senderId, sentTo, recipientId }),
        ...(recipientId === null
            ? []
            : [
                  clearRequestNotification(db, recipientId, senderId),
                  notify(db, recipientId, 'friend_request', senderId),
              ]),
    ]);
};

/**
 * Deletes requests nobody accepted in time, with the username or email typed
 * in each (DESIGN.md, Friends and sharing). They already count for nothing.
 */
export const deleteOldRequests = async (db: Db): Promise<void> => {
    await db
        .delete(friendRequests)
        .where(lte(friendRequests.createdAt, daysAgo(FRIEND_REQUEST_DAYS)));
};

/** Whether the sender has a live request to the recipient, declined or not. */
export const hasRequested = async (
    db: Db,
    senderId: string,
    recipientId: string,
): Promise<boolean> => {
    const found = await db
        .select({ id: friendRequests.id })
        .from(friendRequests)
        .where(and(isFromTo(senderId, recipientId), isLive()))
        .limit(1);
    return found.length > 0;
};

/** Whether `userId` may see the other's photo: a friend, or one asking to be. */
export const mayRecognize = async (
    db: Db,
    userId: string,
    otherId: string,
): Promise<boolean> => {
    const friendship = await findFriendship(db, userId, otherId);
    return friendship === undefined
        ? hasRequested(db, otherId, userId)
        : friendship.status === 'accepted';
};

/**
 * Makes friends of `userId` and the person who asked them. Returns false
 * without a live request, or when a block got there first.
 */
export const acceptRequest = async (
    db: Db,
    userId: string,
    senderId: string,
): Promise<boolean> => {
    if (!(await hasRequested(db, senderId, userId))) return false;
    const [added] = await db.batch([
        db
            .insert(friendships)
            .values({
                ...pairOf(userId, senderId),
                requestedBy: senderId,
                status: 'accepted',
                acceptedAt: new Date().toISOString(),
            })
            .onConflictDoNothing()
            .returning({ status: friendships.status }),
        ...settleRequests(db, userId, senderId),
    ]);
    if (added.length === 0) return false;
    await announceFriendship(db, userId, senderId);
    return true;
};

/** Hides a request from `userId`; the sender still sees it as pending. */
export const declineRequest = async (
    db: Db,
    userId: string,
    senderId: string,
): Promise<boolean> => {
    const declined = await db
        .update(friendRequests)
        .set({ declinedAt: new Date().toISOString() })
        .where(
            and(
                isFromTo(senderId, userId),
                isNull(friendRequests.declinedAt),
                isLive(),
            ),
        )
        .returning({ id: friendRequests.id });
    if (declined.length === 0) return false;
    await clearRequestNotification(db, userId, senderId);
    return true;
};

export const cancelRequest = async (
    db: Db,
    userId: string,
    id: string,
): Promise<boolean> => {
    const cancelled = await db
        .update(friendRequests)
        .set({ cancelledAt: new Date().toISOString() })
        .where(
            and(
                eq(friendRequests.senderId, userId),
                eq(friendRequests.id, id),
                isNull(friendRequests.cancelledAt),
            ),
        )
        .returning({ recipientId: friendRequests.recipientId });
    const [request] = cancelled;
    if (request === undefined) return false;
    const { recipientId } = request;
    // Unless they were asked another way too, as by username and by email.
    if (
        recipientId !== null &&
        !(await hasRequested(db, userId, recipientId))
    ) {
        await clearRequestNotification(db, recipientId, userId);
    }
    return true;
};

/** Ends a friendship and every share between the two. */
export const unfriend = async (
    db: Db,
    userId: string,
    friendId: string,
): Promise<boolean> => {
    if ((await findFriendship(db, userId, friendId))?.status !== 'accepted') {
        return false;
    }
    const [removed] = await db.batch([
        db
            .delete(friendships)
            .where(
                and(
                    isPair(userId, friendId),
                    eq(friendships.status, 'accepted'),
                ),
            )
            .returning({ status: friendships.status }),
        deleteSharesBetween(db, userId, friendId),
        deleteNotificationsBetween(db, userId, friendId),
        deleteFriendEventsBetween(db, userId, friendId),
    ]);
    return removed.length > 0;
};

/**
 * Removes all there is between two people, whatever it was: for a demo's
 * friends, when the demo becomes a real account.
 */
export const cutTies = (db: Db, a: string, b: string) =>
    [
        db.delete(friendships).where(isPair(a, b)),
        db.delete(friendRequests).where(isBetween(a, b)),
        deleteSharesBetween(db, a, b),
        deleteNotificationsBetween(db, a, b),
        deleteFriendEventsBetween(db, a, b),
    ] as const;

/**
 * Blocks someone: any friendship and shares end, and requests between the two
 * stop reaching anyone, while still looking pending to whoever sent them.
 */
export const block = async (
    db: Db,
    userId: string,
    otherId: string,
): Promise<void> => {
    const blocked = {
        requestedBy: userId,
        status: 'blocked',
        acceptedAt: null,
    } as const;
    await db.batch([
        db
            .insert(friendships)
            .values({ ...pairOf(userId, otherId), ...blocked })
            .onConflictDoUpdate({
                target: [friendships.userLowId, friendships.userHighId],
                set: blocked,
                // A block by the other person stays theirs to undo.
                setWhere: eq(friendships.status, 'accepted'),
            }),
        db
            .update(friendRequests)
            .set({ recipientId: null })
            .where(isBetween(userId, otherId)),
        deleteSharesBetween(db, userId, otherId),
        deleteNotificationsBetween(db, userId, otherId),
        deleteFriendEventsBetween(db, userId, otherId),
    ]);
};

export const unblock = async (
    db: Db,
    userId: string,
    otherId: string,
): Promise<boolean> => {
    const removed = await db
        .delete(friendships)
        .where(
            and(
                isPair(userId, otherId),
                eq(friendships.status, 'blocked'),
                eq(friendships.requestedBy, userId),
            ),
        )
        .returning({ status: friendships.status });
    return removed.length > 0;
};

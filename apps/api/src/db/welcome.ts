import { newId } from '@wwt/shared';
import { and, eq } from 'drizzle-orm';
import type { Db } from '.';
import { pairOf } from './friends';
import {
    activityEvents,
    friendships,
    notifications,
    placeShares,
    users,
} from './schema';

// The welcome friend (DESIGN.md, Friends and sharing): a system account for
// Michael, the founder, that every new account starts out friends with.
// ../welcome/seed.ts makes the account and its places.

/** The same in every environment, and never changed. */
export const WELCOME_FRIEND_ID = '01a2b60e-cee6-70d5-ad26-5a68a55b4729';

/**
 * Makes a new user friends with the welcome friend and shares each of
 * its places with them, notes included. Does nothing where it isn't seeded.
 */
export const befriendWelcomeFriend = async (
    db: Db,
    userId: string,
): Promise<void> => {
    // Each of its places has one event, from when it was first shared.
    const rows = await db
        .select({
            placeId: activityEvents.placeId,
            sharedAt: activityEvents.createdAt,
        })
        .from(users)
        .leftJoin(
            activityEvents,
            and(
                eq(activityEvents.actorId, users.id),
                eq(activityEvents.type, 'place_shared'),
            ),
        )
        .where(eq(users.id, WELCOME_FRIEND_ID))
        .orderBy(activityEvents.id);
    if (rows.length === 0) return;
    // Shared when the event says, not now, as for any share: the activity
    // feed shows an event to the friends whose share has its time.
    const shared = rows.flatMap(({ placeId, sharedAt }) =>
        placeId === null || sharedAt === null ? [] : [{ placeId, sharedAt }],
    );
    await db.batch([
        db.insert(friendships).values({
            ...pairOf(WELCOME_FRIEND_ID, userId),
            requestedBy: WELCOME_FRIEND_ID,
            status: 'accepted',
            acceptedAt: new Date().toISOString(),
        }),
        ...(shared.length === 0
            ? []
            : [
                  db.insert(placeShares).values(
                      shared.map((share) => ({
                          ...share,
                          sharedWithUserId: userId,
                          includeNotes: true,
                      })),
                  ),
                  db.insert(notifications).values(
                      shared.map(({ placeId }) => ({
                          id: newId(),
                          userId,
                          type: 'place_shared' as const,
                          actorId: WELCOME_FRIEND_ID,
                          placeId,
                      })),
                  ),
              ]),
    ]);
};

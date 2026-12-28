import { INVITE_DAYS, type Invite, type UserSummary } from '@wwt/shared';
import { and, count, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import type { Db } from '.';
import { announceFriendship } from './activity';
import { pairOf, settleRequests, summary } from './friends';
import { friendships, invites, users } from './schema';

// Personal invite links (DESIGN.md, Friends and sharing). The token is the
// permission: only its hash is stored, so reading the database gives nobody a
// working link.

const DAY_MS = 24 * 60 * 60 * 1000;

const base64url = (bytes: Uint8Array): string =>
    btoa(String.fromCharCode(...bytes))
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replaceAll('=', '');

/** A plain SHA-256: the token is 32 random bytes, so it can't be guessed. */
export const hashToken = async (token: string): Promise<string> =>
    base64url(
        new Uint8Array(
            await crypto.subtle.digest(
                'SHA-256',
                new TextEncoder().encode(token),
            ),
        ),
    );

/** 32 random bytes, safe in an address. */
export const newToken = (): string =>
    base64url(crypto.getRandomValues(new Uint8Array(32)));

/** Links made in the last 24 hours, used ones included. */
export const countInvitesToday = async (
    db: Db,
    inviterId: string,
): Promise<number> => {
    const [row] = await db
        .select({ total: count() })
        .from(invites)
        .where(
            and(
                eq(invites.inviterId, inviterId),
                gt(
                    invites.createdAt,
                    new Date(Date.now() - DAY_MS).toISOString(),
                ),
            ),
        );
    return row?.total ?? 0;
};

/** Makes a link, clearing the inviter's expired ones. */
export const createInvite = async (
    db: Db,
    inviterId: string,
): Promise<Invite> => {
    const token = newToken();
    const tokenHash = await hashToken(token);
    const now = Date.now();
    const expiresAt = new Date(now + INVITE_DAYS * DAY_MS).toISOString();
    await db.batch([
        db
            .delete(invites)
            .where(
                and(
                    eq(invites.inviterId, inviterId),
                    lte(invites.expiresAt, new Date(now).toISOString()),
                ),
            ),
        db.insert(invites).values({ tokenHash, inviterId, expiresAt }),
    ]);
    return { token, expiresAt };
};

const isOpen = (tokenHash: string) =>
    and(
        eq(invites.tokenHash, tokenHash),
        isNull(invites.usedAt),
        gt(invites.expiresAt, new Date().toISOString()),
    );

/** Who made a link, while it still works. */
export const findInviter = async (
    db: Db,
    token: string,
): Promise<UserSummary | undefined> => {
    const [inviter] = await db
        .select(summary)
        .from(invites)
        .innerJoin(users, eq(users.id, invites.inviterId))
        .where(isOpen(await hashToken(token)));
    return inviter;
};

/**
 * Uses up a link and makes the two friends, both or neither. Returns false
 * when someone else got to it first, or a block between the two did.
 */
export const acceptInvite = async (
    db: Db,
    userId: string,
    inviterId: string,
    token: string,
): Promise<boolean> => {
    const tokenHash = await hashToken(token);
    const now = new Date().toISOString();
    const { userLowId, userHighId } = pairOf(userId, inviterId);
    const [, added] = await db.batch([
        db
            .update(invites)
            .set({ usedBy: userId, usedAt: now })
            .where(and(isOpen(tokenHash), eq(invites.inviterId, inviterId))),
        // Only if the update above was the one that used it.
        db
            .insert(friendships)
            .select(
                db
                    .select({
                        userLowId: sql<string>`${userLowId}`.as('user_low_id'),
                        userHighId: sql<string>`${userHighId}`.as(
                            'user_high_id',
                        ),
                        requestedBy: invites.inviterId,
                        status: sql<'accepted'>`'accepted'`.as('status'),
                        createdAt: sql<string>`${now}`.as('created_at'),
                        acceptedAt: sql<string>`${now}`.as('accepted_at'),
                    })
                    .from(invites)
                    .where(
                        and(
                            eq(invites.tokenHash, tokenHash),
                            eq(invites.usedBy, userId),
                            eq(invites.usedAt, now),
                        ),
                    ),
            )
            .onConflictDoNothing()
            .returning({ status: friendships.status }),
        ...settleRequests(db, userId, inviterId),
    ]);
    if (added.length === 0) return false;
    await announceFriendship(db, userId, inviterId);
    return true;
};

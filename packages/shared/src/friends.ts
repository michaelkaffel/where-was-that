import * as z from 'zod';
import { timestampSchema } from './time';
import { emailSchema, userSummarySchema, usernameSchema } from './users';

// Friendship is mutual and needs consent (DESIGN.md, Friends and sharing).
// A pair of users has one friendships row; requests are addressed by the
// other person's user id, since the row has no id of its own.

/** The friendships.status column. "None" is the absence of a row. */
export const friendshipStatusSchema = z.enum([
    'pending',
    'accepted',
    'blocked',
]);

export type FriendshipStatus = z.infer<typeof friendshipStatusSchema>;

/**
 * Body of `POST /friends/requests`: an exact username or email. A username
 * can't contain `@`, so the two never overlap. The response is the same
 * whether or not anyone matched, so nobody can probe for accounts.
 */
export const sendFriendRequestSchema = z.object({
    to: z.union([emailSchema, usernameSchema]),
});

export type SendFriendRequest = z.infer<typeof sendFriendRequestSchema>;

/** A pending request, from the side of the user looking at it. */
export const friendRequestSchema = z.object({
    user: userSummarySchema,
    sentAt: timestampSchema,
});

export type FriendRequest = z.infer<typeof friendRequestSchema>;

/** Response of `GET /friends/requests`. */
export const friendRequestsSchema = z.object({
    incoming: z.array(friendRequestSchema),
    outgoing: z.array(friendRequestSchema),
});

export type FriendRequests = z.infer<typeof friendRequestsSchema>;

/** One entry in the response of `GET /friends`. */
export const friendSchema = z.object({
    user: userSummarySchema,
    friendsSince: timestampSchema,
});

export type Friend = z.infer<typeof friendSchema>;

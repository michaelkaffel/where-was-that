import * as z from 'zod';
import { idSchema } from './ids';
import { timestampSchema } from './time';
import { emailSchema, userSummarySchema, usernameSchema } from './users';

// Friendship is mutual and needs consent (DESIGN.md, Friends and sharing).
// A pair of users has at most one friendships row. Requests are kept apart
// from it, since one may name nobody: the sender sees only what they typed.

/** The friendships.status column. "None" is the absence of a row. */
export const friendshipStatusSchema = z.enum(['accepted', 'blocked']);

export type FriendshipStatus = z.infer<typeof friendshipStatusSchema>;

/**
 * Body of `POST /friends/requests`: an exact username or email. A username
 * can't contain `@`, so the two never overlap. The response is the same
 * whether or not anyone matched, so nobody can probe for accounts.
 */
export const sendFriendRequestSchema = z.object({
    /** 254 is the longest an email address can be. */
    to: z
        .string()
        .max(254)
        .pipe(z.union([emailSchema, usernameSchema])),
});

export type SendFriendRequest = z.infer<typeof sendFriendRequestSchema>;

/** How many requests one person can send in 24 hours, cancelled ones included. */
export const FRIEND_REQUESTS_PER_DAY = 20;

/** How long an unanswered request lasts. */
export const FRIEND_REQUEST_DAYS = 30;

/**
 * What sending a request answers. `accepted` only when the person named by
 * username had already asked the sender, which makes them friends at once.
 */
export const sendFriendRequestResultSchema = z.object({
    status: z.enum(['sent', 'accepted']),
});

export type SendFriendRequestResult = z.infer<
    typeof sendFriendRequestResultSchema
>;

/** A request someone sent to the user. */
export const friendRequestSchema = z.object({
    user: userSummarySchema,
    sentAt: timestampSchema,
});

export type FriendRequest = z.infer<typeof friendRequestSchema>;

/**
 * A request the user sent: what they typed, never who it matched or whether
 * it was declined, so it can't be used to check for accounts.
 */
export const sentRequestSchema = z.object({
    id: idSchema,
    to: z.string(),
    sentAt: timestampSchema,
});

export type SentRequest = z.infer<typeof sentRequestSchema>;

/** Response of `GET /friends/requests`, the latest first. */
export const friendRequestsSchema = z.object({
    incoming: z.array(friendRequestSchema),
    outgoing: z.array(sentRequestSchema),
});

export type FriendRequests = z.infer<typeof friendRequestsSchema>;

/** One of the user's friends. */
export const friendSchema = z.object({
    user: userSummarySchema,
    friendsSince: timestampSchema,
    /**
     * The account everyone starts out friends with. Nobody reads it, so
     * places can't be shared with it, and unfriending it is for good.
     */
    isWelcome: z.boolean(),
});

export type Friend = z.infer<typeof friendSchema>;

/** Response of `GET /friends`, by name. */
export const friendListSchema = z.object({ friends: z.array(friendSchema) });

export type FriendList = z.infer<typeof friendListSchema>;

/** Response of `GET /blocks`: the people the user has blocked, by name. */
export const blockListSchema = z.object({
    blocked: z.array(userSummarySchema),
});

export type BlockList = z.infer<typeof blockListSchema>;

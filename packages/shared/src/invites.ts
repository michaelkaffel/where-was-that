import * as z from 'zod';
import { timestampSchema } from './time';
import { userSummarySchema } from './users';

// Personal invite links (DESIGN.md, Friends and sharing). Each works for one
// person: whoever accepts it becomes friends with the person who made it. The
// database stores only a hash of the token, so the token itself is shown
// once, when it's made.

/** How long an unused link works. */
export const INVITE_DAYS = 14;

/** How many links one person can make in 24 hours. */
export const INVITES_PER_DAY = 20;

/**
 * The token in an invite link: 32 random bytes, base64url-encoded without
 * padding (43 characters). The API makes it with Web Crypto.
 */
export const inviteTokenSchema = z
    .string()
    .regex(/^[A-Za-z0-9_-]{43}$/, 'Not a valid invite token');

export type InviteToken = z.infer<typeof inviteTokenSchema>;

/** Response of `POST /invites`: a new link's token, the only time it's sent. */
export const inviteSchema = z.object({
    token: inviteTokenSchema,
    expiresAt: timestampSchema,
});

export type Invite = z.infer<typeof inviteSchema>;

/**
 * Body of `POST /invites/look` and `POST /invites/accept`. In the body, never
 * the address, so a working token isn't written to request logs.
 */
export const inviteTokenBodySchema = z.object({ token: inviteTokenSchema });

export type InviteTokenBody = z.infer<typeof inviteTokenBodySchema>;

/** Response of `POST /invites/look`: who made a link that still works. */
export const inviteDetailsSchema = z.object({
    inviter: userSummarySchema,
    /**
     * Their photo as a data URL, or null without one. Whoever holds the link
     * may be signed out, and couldn't load it from the avatar route.
     */
    photo: z.string().startsWith('data:image/').nullable(),
});

export type InviteDetails = z.infer<typeof inviteDetailsSchema>;

/** Response of `POST /invites/accept`. */
export const acceptInviteResultSchema = z.object({
    /** `already_friends` leaves the link unused. */
    status: z.enum(['accepted', 'already_friends']),
});

export type AcceptInviteResult = z.infer<typeof acceptInviteResultSchema>;

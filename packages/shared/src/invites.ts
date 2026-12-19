import * as z from 'zod';
import { timestampSchema } from './time';

// Personal invite links (DESIGN.md, Friends and sharing). Signing up through
// one sends a friend request from the inviter. The database stores only a
// hash of the token, so the token itself is shown once, when it's made.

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

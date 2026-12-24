import * as z from 'zod';
import { userIdSchema } from './ids';
import { planSchema } from './plans';
import { timestampSchema } from './time';

// Users as others see them, and as they see and edit themselves on the
// account settings page (DESIGN.md, Account settings). Sign-up, sign-in and
// the email and password settings are Better Auth's (DESIGN.md, Authentication).

/**
 * Lowercased, so `Sam_99` and `sam_99` are one username. The character set and
 * length match Better Auth's username plugin, which will own the column.
 */
export const usernameSchema = z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(30)
    .regex(/^[a-z0-9_.]+$/, 'Use letters, numbers, underscores and dots');

/** Trimmed and lowercased before the format check, so a pasted address still matches. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const displayNameSchema = z.string().trim().min(1).max(50);

/** Password length limits, enforced by the API (Better Auth) and the forms. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

/** Not trimmed: spaces are part of a passphrase. */
export const passwordSchema = z
    .string()
    .min(PASSWORD_MIN_LENGTH, `Use at least ${PASSWORD_MIN_LENGTH} characters`)
    .max(PASSWORD_MAX_LENGTH, `Use at most ${PASSWORD_MAX_LENGTH} characters`);

/**
 * Where a user's avatar photo is kept on R2. Made by the API when one is
 * uploaded, never sent by a browser; it changes with each new photo.
 */
export const avatarKeySchema = z.string().min(1).max(200);

/** The longest side of an avatar photo, which the browser crops square. */
export const AVATAR_PIXELS = 256;

/** The largest avatar file the API takes; most are a quarter of this. */
export const AVATAR_MAX_BYTES = 80 * 1024;

/** What adding, replacing or removing an avatar photo answers. */
export const avatarChangeSchema = z.object({
    avatarKey: avatarKeySchema.nullable(),
});

export type AvatarChange = z.infer<typeof avatarChangeSchema>;

/**
 * How a user appears to others: in friend lists, requests, shared places,
 * activity and notifications. Never the email.
 */
export const userSummarySchema = z.object({
    id: userIdSchema,
    username: usernameSchema,
    displayName: displayNameSchema,
    /** Null until the user adds a photo; the web app then draws their initials. */
    avatarKey: avatarKeySchema.nullable(),
});

export type UserSummary = z.infer<typeof userSummarySchema>;

/** The signed-in user's own account, as the settings page shows it. */
export const accountSchema = userSummarySchema.extend({
    email: emailSchema,
    plan: planSchema,
    /** False for Google-only accounts, which have no password to change (as in v1). */
    hasPassword: z.boolean(),
    createdAt: timestampSchema,
});

export type Account = z.infer<typeof accountSchema>;

/**
 * Body of a profile edit from the settings page: any of the fields, at least
 * one. The username can change at any time. The avatar has routes of its own.
 */
export const updateProfileSchema = z
    .object({
        username: usernameSchema,
        displayName: displayNameSchema,
    })
    .partial()
    .refine((update) => Object.keys(update).length > 0, {
        message: 'Nothing to update',
    });

export type UpdateProfile = z.infer<typeof updateProfileSchema>;

/**
 * Body of the delete-account request. Deleting is immediate, so the user signs
 * in again first: a password account sends its password, and a Google-only
 * account needs a fresh Google sign-in instead (the API checks the session's
 * age). Either way they type "delete" to confirm.
 */
export const deleteAccountSchema = z.object({
    /** Checked by Better Auth; required for accounts that have a password. */
    password: z.string().min(1).max(256).optional(),
    confirmation: z.string().trim().toLowerCase().pipe(z.literal('delete')),
});

export type DeleteAccountInput = z.input<typeof deleteAccountSchema>;
export type DeleteAccount = z.output<typeof deleteAccountSchema>;

/**
 * What a successful email sign-up answers, whether or not the email already
 * had an account, so sign-up can't be used to check who has one. A new
 * account gets a verification email; an existing one gets nothing.
 */
export const signUpResultSchema = z.object({
    status: z.literal('check_email'),
});

export type SignUpResult = z.infer<typeof signUpResultSchema>;

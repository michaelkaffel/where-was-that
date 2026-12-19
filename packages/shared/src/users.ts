import * as z from 'zod';
import { userIdSchema } from './ids';

// The parts of a user that other people see. Accounts themselves (sign-up,
// profile edits, plans) come with auth in build step 4.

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

/** How a user appears to others: in friend lists, requests and shared places. Never the email. */
export const userSummarySchema = z.object({
    id: userIdSchema,
    username: usernameSchema,
    displayName: displayNameSchema,
});

export type UserSummary = z.infer<typeof userSummarySchema>;

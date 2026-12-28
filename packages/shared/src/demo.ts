import * as z from 'zod';
import {
    displayNameSchema,
    emailSchema,
    passwordSchema,
    usernameSchema,
} from './users';

// Demo mode (DESIGN.md, Demo mode).

/** How long a demo lasts. */
export const DEMO_HOURS = 24;

/** Body of a request for a demo: what Turnstile gave the visitor's browser. */
export const startDemoSchema = z.object({
    token: z.string().min(1).max(2048),
});

export type StartDemo = z.infer<typeof startDemoSchema>;

/** Body of a request to keep a demo as a real account, as at sign-up. */
export const keepDemoSchema = z.object({
    name: displayNameSchema,
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
});

export type KeepDemo = z.infer<typeof keepDemoSchema>;

/** The same whether or not the email already has an account. */
export type KeepDemoResult = { status: 'check_email' };

import * as z from 'zod';

// Demo mode (DESIGN.md, Demo mode).

/** How long a demo lasts. */
export const DEMO_HOURS = 24;

/** Body of a request for a demo: what Turnstile gave the visitor's browser. */
export const startDemoSchema = z.object({
    token: z.string().min(1).max(2048),
});

export type StartDemo = z.infer<typeof startDemoSchema>;

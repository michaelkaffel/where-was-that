import * as z from 'zod';

// Plan limits are defined here once and read by the API (which enforces them)
// and the web app (which shows upgrade prompts). See DESIGN.md, Decisions:
// "Paid tier" and "Payments".

export const planSchema = z.enum(['free', 'paid']);

export type Plan = z.infer<typeof planSchema>;

/**
 * What a plan limits, each counted by the API with a count query:
 * - `places`: places the user owns, saved copies of friends' places included.
 *   Places shared with them don't count.
 * - `customCategories`: categories beyond the three defaults (Campsites, Hikes
 *   and Overlooks), which every user has and never count.
 */
export type LimitedResource = 'places' | 'customCategories';

/** The most of each resource a plan allows; `null` means unlimited. */
export const PLAN_LIMITS = {
    free: { places: 50, customCategories: 3 },
    paid: { places: null, customCategories: null },
} as const satisfies Record<Plan, Record<LimitedResource, number | null>>;

/**
 * Whether a user on `plan` who already has `currentCount` of `resource` may add
 * one more. Limits only block adding: a user over a limit (for example after a
 * paid plan lapses) keeps everything, but can't add more until they're back
 * under it or upgrade.
 */
export const canAdd = (
    plan: Plan,
    resource: LimitedResource,
    currentCount: number,
): boolean => {
    const limit = PLAN_LIMITS[plan][resource];
    return limit === null || currentCount < limit;
};

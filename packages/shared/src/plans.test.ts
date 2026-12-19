import { describe, expect, it } from 'vitest';
import { PLAN_LIMITS, canAdd, planSchema } from './plans';

describe('planSchema', () => {
    it('accepts the two plans', () => {
        expect(planSchema.safeParse('free').success).toBe(true);
        expect(planSchema.safeParse('paid').success).toBe(true);
    });

    it('rejects anything else', () => {
        expect(planSchema.safeParse('pro').success).toBe(false);
    });
});

describe('PLAN_LIMITS', () => {
    it('matches DESIGN.md: free is 50 places and 3 custom categories, paid is unlimited', () => {
        expect(PLAN_LIMITS).toEqual({
            free: { places: 50, customCategories: 3 },
            paid: { places: null, customCategories: null },
        });
    });
});

describe('canAdd', () => {
    it('allows adding up to the free limit, and not past it', () => {
        expect(canAdd('free', 'places', 49)).toBe(true);
        expect(canAdd('free', 'places', 50)).toBe(false);
        expect(canAdd('free', 'customCategories', 2)).toBe(true);
        expect(canAdd('free', 'customCategories', 3)).toBe(false);
    });

    it('blocks adding for a user already over the limit, as after a paid plan lapses', () => {
        expect(canAdd('free', 'places', 120)).toBe(false);
    });

    it('never blocks a paid user', () => {
        expect(canAdd('paid', 'places', 10_000)).toBe(true);
        expect(canAdd('paid', 'customCategories', 10_000)).toBe(true);
    });
});

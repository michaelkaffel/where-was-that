import { describe, expect, it } from 'vitest';
import { emailSchema, usernameSchema } from './users';

describe('usernameSchema', () => {
    it('trims and lowercases, so one person has one username', () => {
        expect(usernameSchema.parse(' Sam_99 ')).toBe('sam_99');
    });

    it('allows letters, numbers, underscores and dots', () => {
        expect(usernameSchema.safeParse('trail.runner_2').success).toBe(true);
    });

    it('rejects spaces, @ and other symbols', () => {
        expect(usernameSchema.safeParse('sam smith').success).toBe(false);
        expect(usernameSchema.safeParse('sam@home').success).toBe(false);
        expect(usernameSchema.safeParse('sam!').success).toBe(false);
    });

    it('allows 3 to 30 characters', () => {
        expect(usernameSchema.safeParse('ab').success).toBe(false);
        expect(usernameSchema.safeParse('abc').success).toBe(true);
        expect(usernameSchema.safeParse('a'.repeat(30)).success).toBe(true);
        expect(usernameSchema.safeParse('a'.repeat(31)).success).toBe(false);
    });
});

describe('emailSchema', () => {
    it('trims and lowercases before checking the format', () => {
        expect(emailSchema.parse(' Sam@Example.COM ')).toBe('sam@example.com');
    });

    it('rejects text that is not an email', () => {
        expect(emailSchema.safeParse('sam').success).toBe(false);
        expect(emailSchema.safeParse('sam@').success).toBe(false);
    });
});

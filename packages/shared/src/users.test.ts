import { describe, expect, it } from 'vitest';
import { newId } from './ids';
import {
    deleteAccountSchema,
    emailSchema,
    passwordSchema,
    updateProfileSchema,
    userSummarySchema,
    usernameSchema,
} from './users';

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

describe('userSummarySchema', () => {
    const sam = { id: newId(), username: 'sam_99', displayName: 'Sam' };

    it('accepts a user with or without an avatar photo', () => {
        expect(
            userSummarySchema.safeParse({ ...sam, avatarKey: null }).success,
        ).toBe(true);
        expect(
            userSummarySchema.safeParse({
                ...sam,
                avatarKey: 'avatars/user-1.webp',
            }).success,
        ).toBe(true);
    });

    it('requires avatarKey, null when there is no photo', () => {
        expect(userSummarySchema.safeParse(sam).success).toBe(false);
    });

    it('never carries the email', () => {
        const parsed = userSummarySchema.parse({
            ...sam,
            avatarKey: null,
            email: 'sam@example.com',
        });
        expect(parsed).not.toHaveProperty('email');
    });
});

describe('updateProfileSchema', () => {
    it('accepts one field, normalized', () => {
        expect(updateProfileSchema.parse({ username: ' New_Name ' })).toEqual({
            username: 'new_name',
        });
    });

    it('accepts null to remove the avatar photo', () => {
        expect(updateProfileSchema.parse({ avatarKey: null })).toEqual({
            avatarKey: null,
        });
    });

    it('rejects an empty update', () => {
        expect(updateProfileSchema.safeParse({}).success).toBe(false);
    });

    it('drops the email and plan, which a profile edit cannot change', () => {
        const update = {
            displayName: 'Sam',
            email: 'new@example.com',
            plan: 'paid',
        };
        expect(updateProfileSchema.parse(update)).toEqual({
            displayName: 'Sam',
        });
    });
});

describe('deleteAccountSchema', () => {
    it('accepts "delete" typed in any case, with spaces', () => {
        expect(deleteAccountSchema.parse({ confirmation: ' Delete ' })).toEqual(
            {
                confirmation: 'delete',
            },
        );
    });

    it('takes the password of a password account', () => {
        expect(
            deleteAccountSchema.safeParse({
                password: 'hunter2!',
                confirmation: 'delete',
            }).success,
        ).toBe(true);
    });

    it('rejects any other confirmation', () => {
        expect(
            deleteAccountSchema.safeParse({ confirmation: 'yes' }).success,
        ).toBe(false);
        expect(deleteAccountSchema.safeParse({}).success).toBe(false);
    });

    it('rejects an empty password', () => {
        expect(
            deleteAccountSchema.safeParse({
                password: '',
                confirmation: 'delete',
            }).success,
        ).toBe(false);
    });
});

describe('passwordSchema', () => {
    it('accepts 8 to 128 characters, spaces kept', () => {
        expect(passwordSchema.parse('  8 chars')).toBe('  8 chars');
        expect(passwordSchema.safeParse('x'.repeat(128)).success).toBe(true);
    });

    it('refuses shorter or longer', () => {
        expect(passwordSchema.safeParse('7 chars').success).toBe(false);
        expect(passwordSchema.safeParse('x'.repeat(129)).success).toBe(false);
    });
});

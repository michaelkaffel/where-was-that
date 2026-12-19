import { describe, expect, it } from 'vitest';
import {
    DEFAULT_CATEGORY_NAMES,
    categoryNameSchema,
    createCategorySchema,
    updateCategorySchema,
} from './categories';

describe('DEFAULT_CATEGORY_NAMES', () => {
    it('are the three from v1, in order', () => {
        expect(DEFAULT_CATEGORY_NAMES).toEqual([
            'Campsites',
            'Hikes',
            'Overlooks',
        ]);
    });

    it('are valid category names', () => {
        for (const name of DEFAULT_CATEGORY_NAMES) {
            expect(categoryNameSchema.safeParse(name).success).toBe(true);
        }
    });
});

describe('categoryNameSchema', () => {
    it('trims spaces', () => {
        expect(categoryNameSchema.parse('  Hot springs ')).toBe('Hot springs');
    });

    it('rejects an empty or blank name', () => {
        expect(categoryNameSchema.safeParse('').success).toBe(false);
        expect(categoryNameSchema.safeParse('   ').success).toBe(false);
    });

    it('allows 40 characters, not 41', () => {
        expect(categoryNameSchema.safeParse('a'.repeat(40)).success).toBe(true);
        expect(categoryNameSchema.safeParse('a'.repeat(41)).success).toBe(
            false,
        );
    });
});

describe('createCategorySchema and updateCategorySchema', () => {
    it('take a name', () => {
        expect(createCategorySchema.parse({ name: 'Lakes' })).toEqual({
            name: 'Lakes',
        });
        expect(updateCategorySchema.parse({ name: 'Lakes' })).toEqual({
            name: 'Lakes',
        });
    });

    it('drop fields the client may not set', () => {
        expect(
            createCategorySchema.parse({ name: 'Lakes', isDefault: true }),
        ).toEqual({
            name: 'Lakes',
        });
    });
});

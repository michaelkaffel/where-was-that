import { describe, expect, it } from 'vitest';
import * as z from 'zod';
import { newId } from './ids';
import { pageQuerySchema, pageSchema } from './pagination';

describe('pageQuerySchema', () => {
    it('defaults to the first page of 20', () => {
        expect(pageQuerySchema.parse({})).toEqual({ limit: 20 });
    });

    it('turns the limit from the query string into a number', () => {
        expect(pageQuerySchema.parse({ limit: '5' })).toEqual({ limit: 5 });
    });

    it('allows a limit of 1 to 50', () => {
        expect(pageQuerySchema.safeParse({ limit: '0' }).success).toBe(false);
        expect(pageQuerySchema.safeParse({ limit: '50' }).success).toBe(true);
        expect(pageQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
        expect(pageQuerySchema.safeParse({ limit: 'many' }).success).toBe(
            false,
        );
    });

    it('takes an id as the cursor', () => {
        const before = newId();
        expect(pageQuerySchema.parse({ before })).toEqual({
            before,
            limit: 20,
        });
        expect(pageQuerySchema.safeParse({ before: 'yesterday' }).success).toBe(
            false,
        );
    });
});

describe('pageSchema', () => {
    const pageOfNumbers = pageSchema(z.number());

    it('holds items and the next cursor', () => {
        const page = { items: [1, 2], nextCursor: newId() };
        expect(pageOfNumbers.parse(page)).toEqual(page);
    });

    it('has a null cursor on the last page', () => {
        expect(
            pageOfNumbers.safeParse({ items: [], nextCursor: null }).success,
        ).toBe(true);
    });

    it('checks every item', () => {
        expect(
            pageOfNumbers.safeParse({ items: [1, 'two'], nextCursor: null })
                .success,
        ).toBe(false);
    });
});

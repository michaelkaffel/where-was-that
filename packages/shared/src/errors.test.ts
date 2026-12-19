import { describe, expect, it } from 'vitest';
import { apiErrorSchema } from './errors';

describe('apiErrorSchema', () => {
    it('accepts a code and a message', () => {
        const body = { error: { code: 'not_found', message: 'Not found' } };
        expect(apiErrorSchema.parse(body)).toEqual(body);
    });

    it('keeps codes in snake_case, for code to match on', () => {
        const body = { error: { code: 'Not Found', message: 'Not found' } };
        expect(apiErrorSchema.safeParse(body).success).toBe(false);
    });
});

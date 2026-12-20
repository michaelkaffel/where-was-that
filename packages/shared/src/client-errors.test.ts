import { describe, expect, it } from 'vitest';
import { clientErrorReportSchema } from './client-errors';

const valid = {
    source: 'error',
    message: 'Cannot read properties of undefined',
    stack: 'TypeError: Cannot read properties of undefined\n    at a (/assets/index.js:1:2)',
    path: '/places',
} as const;

describe('clientErrorReportSchema', () => {
    it('accepts a report, with or without a stack', () => {
        expect(clientErrorReportSchema.parse(valid)).toEqual(valid);
        const withoutStack = {
            source: valid.source,
            message: valid.message,
            path: valid.path,
        };
        expect(clientErrorReportSchema.parse(withoutStack)).toEqual(
            withoutStack,
        );
    });

    it('drops fields it does not list', () => {
        expect(
            clientErrorReportSchema.parse({ ...valid, userId: 'someone' }),
        ).toEqual(valid);
    });

    it.each([
        ['an unknown source', { source: 'console' }],
        ['an empty message', { message: '' }],
        ['a message over 1000 characters', { message: 'x'.repeat(1001) }],
        ['a stack over 8000 characters', { stack: 'x'.repeat(8001) }],
        ['a full URL as the path', { path: 'https://evil.example/' }],
        ['a path over 500 characters', { path: `/${'x'.repeat(500)}` }],
    ])('refuses %s', (_name, change) => {
        expect(
            clientErrorReportSchema.safeParse({ ...valid, ...change }).success,
        ).toBe(false);
    });
});

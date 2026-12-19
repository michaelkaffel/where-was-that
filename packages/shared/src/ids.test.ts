import { v4 as uuidv4 } from 'uuid';
import { describe, expect, it } from 'vitest';
import { idSchema, newId } from './ids';

describe('idSchema', () => {
    it('accepts a new id', () => {
        expect(idSchema.safeParse(newId()).success).toBe(true);
    });

    it('rejects other UUID versions', () => {
        expect(idSchema.safeParse(uuidv4()).success).toBe(false);
    });

    it('rejects uppercase, so one id has one spelling', () => {
        expect(idSchema.safeParse(newId().toUpperCase()).success).toBe(false);
    });

    it('rejects text that is not a UUID', () => {
        expect(idSchema.safeParse('').success).toBe(false);
        expect(idSchema.safeParse('not-an-id').success).toBe(false);
    });
});

describe('newId', () => {
    it('makes ids that sort in creation order, even within one millisecond', () => {
        const ids = Array.from({ length: 1000 }, () => newId());
        expect([...ids].sort()).toEqual(ids);
        expect(new Set(ids).size).toBe(ids.length);
    });
});

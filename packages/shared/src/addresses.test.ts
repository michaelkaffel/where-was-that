import { describe, expect, it } from 'vitest';
import { addressAtSchema, addressSearchSchema } from './addresses';

describe('addressSearchSchema', () => {
    it('trims, and needs three letters', () => {
        expect(addressSearchSchema.parse({ q: ' Zion ' })).toEqual({
            q: 'Zion',
        });
        expect(addressSearchSchema.safeParse({ q: ' ab ' }).success).toBe(
            false,
        );
        expect(
            addressSearchSchema.safeParse({ q: 'x'.repeat(201) }).success,
        ).toBe(false);
    });
});

describe('addressAtSchema', () => {
    it('reads a point from text', () => {
        expect(addressAtSchema.parse({ lat: '44.42', lng: '-121.8' })).toEqual({
            lat: 44.42,
            lng: -121.8,
        });
    });

    it.each([
        { lat: '', lng: '0' },
        { lat: 'north', lng: '0' },
        { lat: '91', lng: '0' },
        { lat: '0' },
    ])('refuses %j', (point) => {
        expect(addressAtSchema.safeParse(point).success).toBe(false);
    });
});

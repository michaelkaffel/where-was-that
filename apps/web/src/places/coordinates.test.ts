import { describe, expect, it } from 'vitest';
import { formatCoordinates, parseCoordinates } from './coordinates';

describe('parseCoordinates', () => {
    it.each([
        ['44.42, -121.8'],
        ['  44.42,-121.8 '],
        ['44.42 -121.8'],
        ['(44.42, -121.8)'],
        ['44.42°, -121.8°'],
    ])('reads %s', (text) => {
        expect(parseCoordinates(text)).toEqual({ lat: 44.42, lng: -121.8 });
    });

    it.each([
        [''],
        ['44.42'],
        ['44.42,'],
        ['Suttle Lake'],
        ['44.42, -121.8, 3'],
        // Longitude first: no such latitude.
        ['-121.8, 44.42'],
        ['44.42, 181'],
    ])('refuses "%s"', (text) => {
        expect(parseCoordinates(text)).toBeNull();
    });
});

describe('formatCoordinates', () => {
    it.each([
        [{ lat: 44.42, lng: -121.8 }, '44.42, -121.8'],
        [{ lat: 44.4212345678, lng: -121.8 }, '44.421235, -121.8'],
        [{ lat: 0.00000001, lng: 0 }, '0, 0'],
    ])('writes %o so it reads back', (point, text) => {
        expect(formatCoordinates(point)).toBe(text);
        expect(parseCoordinates(text)).not.toBeNull();
    });
});

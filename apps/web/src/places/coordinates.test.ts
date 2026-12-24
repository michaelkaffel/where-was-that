import { describe, expect, it } from 'vitest';
import {
    formatCoordinates,
    googleMapsUrl,
    parseCoordinates,
} from './coordinates';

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

it('links to the point in Google Maps', () => {
    const url = new URL(googleMapsUrl({ lat: 44.42, lng: -121.8 }));
    expect(url.origin + url.pathname).toBe(
        'https://www.google.com/maps/search/',
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
        api: '1',
        query: '44.42, -121.8',
    });
});

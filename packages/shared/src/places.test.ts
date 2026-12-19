import { describe, expect, it } from 'vitest';
import { newId } from './ids';
import {
    createPlaceSchema,
    placeSummarySchema,
    setFavoriteSchema,
    updatePlaceSchema,
} from './places';
import type { CreatePlaceInput } from './places';

const minimal = (): CreatePlaceInput => ({
    id: newId(),
    categoryId: newId(),
    title: 'Blue Lake campsite',
    lat: 44.4605,
    lng: -110.8281,
    visitedOn: '2026-08-14',
    capturedAt: '2026-08-14T18:32:10.000Z',
});

/** A minimal place with one field left out. */
const without = (field: keyof CreatePlaceInput): Partial<CreatePlaceInput> => {
    const place: Partial<CreatePlaceInput> = minimal();
    delete place[field];
    return place;
};

describe('createPlaceSchema', () => {
    it('fills the optional fields with their defaults', () => {
        const place = createPlaceSchema.parse(minimal());
        expect(place.description).toBe('');
        expect(place.addressText).toBeNull();
        expect(place.imageKey).toBeNull();
    });

    it('keeps a full place as sent, trimmed', () => {
        const input = {
            ...minimal(),
            title: ' Blue Lake campsite ',
            description: 'Site 12, by the water.',
            addressText: 'Blue Lake Rd, Wyoming',
            imageKey: 'places/abc.webp',
        };
        expect(createPlaceSchema.parse(input)).toEqual({
            ...input,
            title: 'Blue Lake campsite',
        });
    });

    it('requires the device-made id and capture time', () => {
        expect(createPlaceSchema.safeParse(without('id')).success).toBe(false);
        expect(createPlaceSchema.safeParse(without('capturedAt')).success).toBe(
            false,
        );
    });

    it('requires a pin', () => {
        expect(createPlaceSchema.safeParse(without('lat')).success).toBe(false);
        expect(
            createPlaceSchema.safeParse({ ...minimal(), lat: null }).success,
        ).toBe(false);
    });

    it('rejects a blank or too-long title', () => {
        expect(
            createPlaceSchema.safeParse({ ...minimal(), title: '  ' }).success,
        ).toBe(false);
        expect(
            createPlaceSchema.safeParse({
                ...minimal(),
                title: 'a'.repeat(101),
            }).success,
        ).toBe(false);
    });

    it('drops fields the client may not set', () => {
        const place = createPlaceSchema.parse({
            ...minimal(),
            ownerId: 'someone-else',
        });
        expect(place).not.toHaveProperty('ownerId');
    });
});

describe('updatePlaceSchema', () => {
    it('accepts one field', () => {
        expect(updatePlaceSchema.parse({ title: 'Renamed' })).toEqual({
            title: 'Renamed',
        });
    });

    it('accepts null to remove the photo or clear the address', () => {
        expect(
            updatePlaceSchema.safeParse({ imageKey: null, addressText: null })
                .success,
        ).toBe(true);
    });

    it('rejects an empty update', () => {
        expect(updatePlaceSchema.safeParse({}).success).toBe(false);
    });

    it('moves a pin only with lat and lng together', () => {
        expect(
            updatePlaceSchema.safeParse({ lat: 44.5, lng: -110.9 }).success,
        ).toBe(true);
        expect(updatePlaceSchema.safeParse({ lat: 44.5 }).success).toBe(false);
    });

    it('cannot change the id or capture time', () => {
        expect(updatePlaceSchema.safeParse({ id: newId() }).success).toBe(
            false,
        );
        expect(
            updatePlaceSchema.safeParse({ capturedAt: '2026-08-14T18:32:10Z' })
                .success,
        ).toBe(false);
    });
});

describe('setFavoriteSchema', () => {
    it('takes a boolean only', () => {
        expect(setFavoriteSchema.safeParse({ isFavorite: true }).success).toBe(
            true,
        );
        expect(setFavoriteSchema.safeParse({ isFavorite: 'yes' }).success).toBe(
            false,
        );
    });
});

describe('placeSummarySchema', () => {
    it('keeps only the id and title', () => {
        const summary = { id: newId(), title: 'Blue Lake campsite' };
        expect(
            placeSummarySchema.parse({ ...summary, lat: 44.46, lng: -110.83 }),
        ).toEqual(summary);
    });
});

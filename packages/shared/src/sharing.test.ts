import { describe, expect, it } from 'vitest';
import { newId } from './ids';
import {
    copySharedPlaceSchema,
    setPlaceSharesSchema,
    sharedPlaceSchema,
} from './sharing';

describe('setPlaceSharesSchema', () => {
    it('accepts a list of friends, each with or without notes', () => {
        const body = {
            shares: [
                { userId: newId(), includeNotes: true },
                { userId: newId(), includeNotes: false },
            ],
        };
        expect(setPlaceSharesSchema.parse(body)).toEqual(body);
    });

    it('accepts an empty list, which makes the place private', () => {
        expect(setPlaceSharesSchema.safeParse({ shares: [] }).success).toBe(
            true,
        );
    });

    it('rejects the same friend twice', () => {
        const share = { userId: newId(), includeNotes: true };
        expect(
            setPlaceSharesSchema.safeParse({ shares: [share, share] }).success,
        ).toBe(false);
    });

    it('requires includeNotes', () => {
        expect(
            setPlaceSharesSchema.safeParse({ shares: [{ userId: newId() }] })
                .success,
        ).toBe(false);
    });
});

describe('sharedPlaceSchema', () => {
    const shared = {
        id: newId(),
        owner: {
            id: newId(),
            username: 'sam_99',
            displayName: 'Sam',
            avatarKey: null,
        },
        categoryName: 'Campsites',
        title: 'Blue Lake campsite',
        description: '',
        lat: 44.4605,
        lng: -110.8281,
        visitedOn: '2026-08-14',
        imageKey: null,
        isFavorite: false,
        notes: null,
        sharedAt: '2026-12-18T17:04:05.000Z',
    };

    it('accepts a shared place without notes', () => {
        expect(sharedPlaceSchema.parse(shared)).toEqual(shared);
    });

    it("leaves out what a friend must not see, such as the owner's address text", () => {
        const parsed = sharedPlaceSchema.parse({
            ...shared,
            addressText: '12 Blue Lake Rd',
        });
        expect(parsed).not.toHaveProperty('addressText');
    });
});

describe('copySharedPlaceSchema', () => {
    it('takes the new place id and a category of mine', () => {
        const body = { id: newId(), categoryId: newId() };
        // The original stays shared unless asked.
        expect(copySharedPlaceSchema.parse(body)).toEqual({
            ...body,
            removeShared: false,
        });
    });
});

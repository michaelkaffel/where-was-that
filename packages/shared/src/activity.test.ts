import { describe, expect, it } from 'vitest';
import { activityEventSchema, activityQuerySchema } from './activity';
import { newId } from './ids';

const sam = {
    id: 'user-1',
    username: 'sam_99',
    displayName: 'Sam',
    avatarKey: null,
};
const alex = {
    id: 'user-2',
    username: 'alex',
    displayName: 'Alex',
    avatarKey: null,
};
const base = { id: newId(), actor: sam, createdAt: '2026-12-18T17:04:05.000Z' };
const place = { id: newId(), title: 'Blue Lake campsite' };

describe('activityEventSchema', () => {
    it('accepts a place event with its place', () => {
        const event = { ...base, type: 'place_shared', place };
        expect(activityEventSchema.parse(event)).toEqual(event);
    });

    it('accepts a friend event with the friend', () => {
        const event = { ...base, type: 'friend_accepted', friend: alex };
        expect(activityEventSchema.parse(event)).toEqual(event);
    });

    it('requires the fields its type needs', () => {
        expect(
            activityEventSchema.safeParse({ ...base, type: 'place_added' })
                .success,
        ).toBe(false);
        expect(
            activityEventSchema.safeParse({
                ...base,
                type: 'friend_accepted',
                place,
            }).success,
        ).toBe(false);
    });

    it('rejects an unknown type', () => {
        expect(
            activityEventSchema.safeParse({
                ...base,
                type: 'place_deleted',
                place,
            }).success,
        ).toBe(false);
    });
});

describe('activityQuerySchema', () => {
    it('defaults to all activity, first page', () => {
        expect(activityQuerySchema.parse({})).toEqual({
            filter: 'all',
            limit: 20,
        });
    });

    it('takes a filter and paging together', () => {
        expect(
            activityQuerySchema.parse({ filter: 'friends', limit: '10' }),
        ).toEqual({
            filter: 'friends',
            limit: 10,
        });
    });

    it('rejects an unknown filter', () => {
        expect(
            activityQuerySchema.safeParse({ filter: 'everyone' }).success,
        ).toBe(false);
    });
});

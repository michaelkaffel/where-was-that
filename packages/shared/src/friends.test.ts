import { describe, expect, it } from 'vitest';
import { newId } from './ids';
import {
    friendRequestsSchema,
    friendshipStatusSchema,
    sendFriendRequestSchema,
} from './friends';

describe('friendshipStatusSchema', () => {
    it('accepts the two stored states', () => {
        for (const status of ['accepted', 'blocked']) {
            expect(friendshipStatusSchema.safeParse(status).success).toBe(true);
        }
    });
    it('rejects anything else, including "none", which is the absence of a row', () => {
        expect(friendshipStatusSchema.safeParse('none').success).toBe(false);
        // Requests have a table of their own.
        expect(friendshipStatusSchema.safeParse('pending').success).toBe(false);
    });
});

describe('sendFriendRequestSchema', () => {
    it('accepts an email, normalized', () => {
        expect(
            sendFriendRequestSchema.parse({ to: ' Sam@Example.com' }),
        ).toEqual({ to: 'sam@example.com' });
    });
    it('accepts a username, normalized', () => {
        expect(sendFriendRequestSchema.parse({ to: 'Sam_99' })).toEqual({
            to: 'sam_99',
        });
    });
    it('rejects something too long to be an address', () => {
        const to = `sam@${'a'.repeat(60)}.${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(60)}.${'e'.repeat(20)}.com`;
        expect(sendFriendRequestSchema.safeParse({ to }).success).toBe(false);
    });
    it('rejects something that is neither', () => {
        expect(
            sendFriendRequestSchema.safeParse({ to: 'sam smith' }).success,
        ).toBe(false);
        expect(sendFriendRequestSchema.safeParse({ to: '' }).success).toBe(
            false,
        );
    });
});

describe('friendRequestsSchema', () => {
    it('holds incoming and outgoing requests', () => {
        const request = {
            user: {
                id: newId(),
                username: 'sam_99',
                displayName: 'Sam',
                avatarKey: null,
            },
            sentAt: '2026-12-18T17:04:05.000Z',
        };
        const sent = {
            id: newId(),
            to: 'alex@example.com',
            sentAt: '2026-12-18T17:04:05.000Z',
        };
        const requests = { incoming: [request], outgoing: [sent] };
        expect(friendRequestsSchema.parse(requests)).toEqual(requests);
    });
});

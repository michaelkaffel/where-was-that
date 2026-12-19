import { describe, expect, it } from 'vitest';
import { newId } from './ids';
import {
    markNotificationsReadSchema,
    notificationPageSchema,
    notificationSchema,
} from './notifications';

const sam = {
    id: 'user-1',
    username: 'sam_99',
    displayName: 'Sam',
    avatarKey: null,
};

const base = {
    id: newId(),
    actor: sam,
    readAt: null,
    createdAt: '2026-12-18T17:04:05.000Z',
};

describe('notificationSchema', () => {
    it('accepts a friend request, which names no place', () => {
        const notification = { ...base, type: 'friend_request' };
        expect(notificationSchema.parse(notification)).toEqual(notification);
    });

    it('accepts a shared place, with the place', () => {
        const notification = {
            ...base,
            type: 'place_shared',
            place: { id: newId(), title: 'Blue Lake campsite' },
        };
        expect(notificationSchema.parse(notification)).toEqual(notification);
    });

    it('requires the place on a place_shared notification', () => {
        expect(
            notificationSchema.safeParse({ ...base, type: 'place_shared' })
                .success,
        ).toBe(false);
    });

    it('accepts a read notification', () => {
        const read = {
            ...base,
            type: 'friend_accepted',
            readAt: '2026-12-18T18:00:00.000Z',
        };
        expect(notificationSchema.safeParse(read).success).toBe(true);
    });
});

describe('notificationPageSchema', () => {
    it('holds a page of notifications and the unread count', () => {
        const page = {
            items: [{ ...base, type: 'friend_request' }],
            nextCursor: null,
            unreadCount: 1,
        };
        expect(notificationPageSchema.parse(page)).toEqual(page);
    });
});

describe('markNotificationsReadSchema', () => {
    it('takes the ids that were seen', () => {
        const body = { ids: [newId(), newId()] };
        expect(markNotificationsReadSchema.parse(body)).toEqual(body);
    });

    it('needs at least one id', () => {
        expect(markNotificationsReadSchema.safeParse({ ids: [] }).success).toBe(
            false,
        );
    });
});

import {
    newId,
    type NotificationPage,
    notificationPageSchema,
} from '@wwt/shared';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import {
    expectError,
    send,
    type SignedInUser,
    userFactory,
} from '../../test/api-client';
import { db } from '../../test/auth-client';
import {
    categories,
    friendRequests,
    friendships,
    invites,
    notifications,
    places,
    users,
} from '../db/schema';

// In-app notifications (DESIGN.md, Friends and sharing).

const signedIn = userFactory({ ipPrefix: '198.18.10', emailPrefix: 'bell' });

type Person = SignedInUser & { username: string; email: string };

const person = async (): Promise<Person> => {
    const user = await signedIn();
    const [row] = await db
        .select({ username: users.username, email: users.email })
        .from(users)
        .where(eq(users.id, user.userId));
    if (row === undefined) throw new Error('No user');
    return { ...user, ...row };
};

let made: Promise<[Person, Person]> | undefined;
let sam: Person;
let alex: Person;

beforeEach(async () => {
    // Signing up costs a password hash, so the tests share two people.
    made ??= Promise.all([person(), person()]);
    [sam, alex] = await made;
    await db.delete(friendRequests);
    await db.delete(friendships);
    await db.delete(invites);
    await db.delete(notifications);
});

const page = async (of: Person, query = ''): Promise<NotificationPage> => {
    const res = await send('GET', `/notifications${query}`, of);
    expect(res.status).toBe(200);
    return notificationPageSchema.parse(await res.json());
};
/** Each as `type from who`, the latest first. */
const seenBy = async (of: Person) =>
    (await page(of)).items.map(
        ({ type, actor }) =>
            `${type} from ${actor.id === sam.userId ? 'sam' : 'alex'}`,
    );

const ask = (from: Person, to: string) =>
    send('POST', '/friends/requests', { ...from, body: { to } });
const answer = (by: Person, to: Person, how: 'accept' | 'decline') =>
    send('POST', `/friends/requests/${to.userId}/${how}`, by);
const read = (by: Person, ids: string[]) =>
    send('POST', '/notifications/read', { ...by, body: { ids } });

/** Notifications for `person`, without going through a friendship. */
const add = async (to: Person, from: Person, howMany: number) => {
    const ids = Array.from({ length: howMany }, () => newId());
    for (const id of ids) {
        await db.insert(notifications).values({
            id,
            userId: to.userId,
            actorId: from.userId,
            type: 'friend_accepted',
        });
    }
    return ids;
};

describe('notifications', () => {
    it('tell someone they were asked, and the asker that they accepted', async () => {
        await ask(sam, alex.username);
        expect(await seenBy(alex)).toEqual(['friend_request from sam']);
        expect(await seenBy(sam)).toEqual([]);
        await answer(alex, sam, 'accept');
        // Answered, so there's nothing left to tell them.
        expect(await seenBy(alex)).toEqual([]);
        expect(await seenBy(sam)).toEqual(['friend_accepted from alex']);
    });

    it('never tell the sender about a decline', async () => {
        await ask(sam, alex.username);
        await answer(alex, sam, 'decline');
        expect(await seenBy(alex)).toEqual([]);
        expect(await seenBy(sam)).toEqual([]);
    });

    it('go when the request is cancelled, unless they were asked twice', async () => {
        await ask(sam, alex.username);
        await ask(sam, alex.email);
        expect(await seenBy(alex)).toEqual(['friend_request from sam']);
        const sent = await db
            .select({ id: friendRequests.id })
            .from(friendRequests);
        const cancel = (id = '') =>
            send('DELETE', `/friends/requests/${id}`, sam);
        await cancel(sent[0]?.id);
        expect(await seenBy(alex)).toEqual(['friend_request from sam']);
        await cancel(sent[1]?.id);
        expect(await seenBy(alex)).toEqual([]);
    });

    it('tell the inviter when their link is accepted', async () => {
        const res = await send('POST', '/invites', sam);
        const { token } = await res.json<{ token: string }>();
        await send('POST', '/invites/accept', { ...alex, body: { token } });
        expect(await seenBy(sam)).toEqual(['friend_accepted from alex']);
        expect(await seenBy(alex)).toEqual([]);
    });

    it('go with the friendship, and stop with a block', async () => {
        const befriend = async () => {
            await ask(sam, alex.username);
            await answer(alex, sam, 'accept');
            expect(await seenBy(sam)).toHaveLength(1);
        };
        await befriend();
        await send('DELETE', `/friends/${sam.userId}`, alex);
        expect(await seenBy(sam)).toEqual([]);
        await befriend();
        await send('POST', `/blocks/${sam.userId}`, alex);
        expect(await seenBy(sam)).toEqual([]);
        await ask(sam, alex.username);
        expect(await seenBy(alex)).toEqual([]);
    });

    it('leave out requests too old to answer', async () => {
        await ask(sam, alex.username);
        await db
            .update(notifications)
            .set({ createdAt: '2026-01-01T00:00:00.000Z' });
        expect(await page(alex)).toMatchObject({ items: [], unreadCount: 0 });
    });

    it('name the place that was shared', async () => {
        const [category] = await db
            .select({ id: categories.id })
            .from(categories)
            .where(eq(categories.ownerId, sam.userId));
        const placeId = newId();
        await db.insert(places).values({
            id: placeId,
            ownerId: sam.userId,
            categoryId: category?.id ?? '',
            title: 'Suttle Lake',
            description: '',
            lat: 44.42,
            lng: -121.8,
            visitedOn: '2026-07-04',
            capturedAt: '2026-07-04T18:30:00.000Z',
        });
        await db.insert(notifications).values({
            id: newId(),
            userId: alex.userId,
            actorId: sam.userId,
            type: 'place_shared',
            placeId,
        });
        expect((await page(alex)).items).toMatchObject([
            {
                type: 'place_shared',
                place: { id: placeId, title: 'Suttle Lake' },
            },
        ]);
    });
});

describe('reading them', () => {
    it('comes a page at a time, with every unread one counted', async () => {
        const ids = (await add(sam, alex, 5)).reverse();
        const first = await page(sam, '?limit=2');
        expect(first.items.map(({ id }) => id)).toEqual(ids.slice(0, 2));
        expect(first.unreadCount).toBe(5);
        const second = await page(
            sam,
            `?limit=3&before=${first.nextCursor ?? ''}`,
        );
        expect(second.items.map(({ id }) => id)).toEqual(ids.slice(2));
        expect(second.nextCursor).toBeNull();
    });

    it('marks only the named ones, a full page at once', async () => {
        const ids = await add(sam, alex, 51);
        const res = await read(sam, ids.slice(0, 50));
        expect(res.status).toBe(204);
        const { items, unreadCount } = await page(sam, '?limit=50');
        expect(unreadCount).toBe(1);
        expect(items[0]?.readAt).toBeNull();
        expect(items[1]?.readAt).not.toBeNull();
        await expectError(await read(sam, ids), 400, 'invalid_request');
        await expectError(await read(sam, []), 400, 'invalid_request');
    });

    it('is for their owner only', async () => {
        const ids = await add(sam, alex, 1);
        expect((await page(alex)).items).toEqual([]);
        await read(alex, ids);
        expect((await page(sam)).unreadCount).toBe(1);
        await expectError(
            await send('GET', '/notifications'),
            401,
            'unauthorized',
        );
        await expectError(
            await send('POST', '/notifications/read', { body: { ids } }),
            401,
            'unauthorized',
        );
        await expectError(
            await send('GET', '/notifications?limit=51', sam),
            400,
            'invalid_request',
        );
    });
});

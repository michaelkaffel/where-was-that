import {
    blockListSchema,
    FRIEND_REQUEST_DAYS,
    FRIEND_REQUESTS_PER_DAY,
    friendListSchema,
    friendRequestsSchema,
    newId,
    sendFriendRequestResultSchema,
} from '@wwt/shared';
import { env } from 'cloudflare:test';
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
    places,
    placeShares,
    users,
} from '../db/schema';

// Friends, requests and blocks (DESIGN.md, Friends and sharing).

const signedIn = userFactory({ ipPrefix: '198.18.8', emailPrefix: 'pal' });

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

// Signing up costs a password hash, so the tests share three people and
// start each time as strangers.
let made: Promise<[Person, Person, Person]> | undefined;
let sam: Person;
let alex: Person;
let kit: Person;

beforeEach(async () => {
    made ??= Promise.all([person(), person(), person()]);
    [sam, alex, kit] = await made;
    await db.delete(friendRequests);
    await db.delete(friendships);
    await db.delete(placeShares);
});

const ask = (from: Person, to: string) =>
    send('POST', '/friends/requests', { ...from, body: { to } });

const asked = async (from: Person, to: string) => {
    const res = await ask(from, to);
    expect(res.status).toBe(201);
    return sendFriendRequestResultSchema.parse(await res.json()).status;
};

const requests = async (of: Person) => {
    const res = await send('GET', '/friends/requests', of);
    return friendRequestsSchema.parse(await res.json());
};
const incoming = async (of: Person) =>
    (await requests(of)).incoming.map(({ user }) => user.id);
const outgoing = async (of: Person) =>
    (await requests(of)).outgoing.map(({ to }) => to);

const friendsOf = async (of: Person) => {
    const res = await send('GET', '/friends', of);
    return friendListSchema
        .parse(await res.json())
        .friends.map(({ user }) => user.id);
};
const blockedBy = async (of: Person) => {
    const res = await send('GET', '/blocks', of);
    return blockListSchema.parse(await res.json()).blocked.map(({ id }) => id);
};

const answer = (by: Person, to: Person, how: 'accept' | 'decline') =>
    send('POST', `/friends/requests/${to.userId}/${how}`, by);
const block = (by: Person, who: Person) =>
    send('POST', `/blocks/${who.userId}`, by);

const expectDone = async (res: Response | Promise<Response>) =>
    expect((await res).status).toBe(204);
const expectNotFound = async (res: Response | Promise<Response>) =>
    expectError(await res, 404, 'not_found');

const makeFriends = async (a: Person, b: Person) => {
    await asked(a, b.username);
    await expectDone(answer(b, a, 'accept'));
};

/** A place of `owner`'s, shared with `friend`. */
const share = async (owner: Person, friend: Person) => {
    const [category] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.ownerId, owner.userId));
    const placeId = newId();
    await db.insert(places).values({
        id: placeId,
        ownerId: owner.userId,
        categoryId: category?.id ?? '',
        title: 'Suttle Lake',
        description: '',
        lat: 44.42,
        lng: -121.8,
        visitedOn: '2026-07-04',
        capturedAt: '2026-07-04T18:30:00.000Z',
    });
    await db
        .insert(placeShares)
        .values({ placeId, sharedWithUserId: friend.userId });
};
const shareCount = () => db.$count(placeShares);

describe('friend requests', () => {
    it('make friends once accepted, whether sent by username or email', async () => {
        for (const to of [alex.username.toUpperCase(), alex.email]) {
            expect(await asked(sam, to)).toBe('sent');
            expect(await incoming(alex)).toEqual([sam.userId]);
            expect(await friendsOf(sam)).toEqual([]);
            await expectDone(answer(alex, sam, 'accept'));
            expect(await friendsOf(sam)).toEqual([alex.userId]);
            expect(await friendsOf(alex)).toEqual([sam.userId]);
            expect(await requests(sam)).toEqual({ incoming: [], outgoing: [] });
            expect(await requests(alex)).toEqual({
                incoming: [],
                outgoing: [],
            });
            await expectDone(send('DELETE', `/friends/${sam.userId}`, alex));
        }
    });

    it('never show the recipient’s email or the sender’s', async () => {
        await asked(sam, alex.username);
        const res = await send('GET', '/friends/requests', alex);
        expect(await res.text()).not.toContain('@');
    });

    it('answer and list the same whether or not anyone has the name', async () => {
        const nobody = 'nobody@example.com';
        const real = await ask(sam, alex.email);
        const none = await ask(sam, nobody);
        expect(none.status).toBe(real.status);
        expect(await none.text()).toBe(await real.text());
        expect((await outgoing(sam)).sort()).toEqual(
            [nobody, alex.email].sort(),
        );
        // And the second time.
        await expectError(await ask(sam, alex.email), 409, 'request_pending');
        await expectError(await ask(sam, nobody), 409, 'request_pending');
    });

    it('reach only a verified email, and no system or demo account', async () => {
        const { userId } = kit;
        const change = (set: Partial<typeof users.$inferInsert>) =>
            db.update(users).set(set).where(eq(users.id, userId));
        const reached = async (to: string) => {
            await db.delete(friendRequests);
            expect(await asked(sam, to)).toBe('sent');
            const [row] = await db.select().from(friendRequests);
            return row?.recipientId;
        };
        expect(await reached(kit.email)).toBe(userId);
        await change({ emailVerified: false });
        expect(await reached(kit.email)).toBeNull();
        await change({ emailVerified: true, isSystem: true });
        expect(await reached(kit.username)).toBeNull();
        await change({
            isSystem: false,
            isDemo: true,
            demoExpiresAt: '2030-01-01T00:00:00.000Z',
        });
        expect(await reached(kit.username)).toBeNull();
        await change({ isDemo: false, demoExpiresAt: null });
        expect(await reached(kit.username)).toBe(userId);
    });

    it('stay pending for the sender when declined', async () => {
        await asked(sam, alex.username);
        await expectDone(answer(alex, sam, 'decline'));
        expect(await incoming(alex)).toEqual([]);
        expect(await outgoing(sam)).toEqual([alex.username]);
        await expectError(
            await ask(sam, alex.username),
            409,
            'request_pending',
        );
        await expectNotFound(answer(alex, sam, 'decline'));
    });

    it('can be cancelled by the sender only', async () => {
        await asked(sam, alex.username);
        const id = (await requests(sam)).outgoing[0]?.id;
        const path = `/friends/requests/${id}`;
        await expectNotFound(send('DELETE', path, alex));
        await expectNotFound(send('DELETE', path, kit));
        expect(await incoming(alex)).toEqual([sam.userId]);
        await expectDone(send('DELETE', path, sam));
        expect(await incoming(alex)).toEqual([]);
        expect(await outgoing(sam)).toEqual([]);
        await expectNotFound(answer(alex, sam, 'accept'));
        await expectNotFound(send('DELETE', path, sam));
        // And sent again.
        expect(await asked(sam, alex.username)).toBe('sent');
    });

    it('can’t be answered by anyone else', async () => {
        await asked(sam, alex.username);
        for (const how of ['accept', 'decline'] as const) {
            await expectNotFound(answer(kit, sam, how));
            // Nor by the sender, to befriend someone without consent.
            await expectNotFound(answer(sam, alex, how));
        }
        expect(await friendsOf(sam)).toEqual([]);
        expect(await incoming(alex)).toEqual([sam.userId]);
    });

    it('sent both ways make friends at once, by username', async () => {
        await asked(sam, alex.username);
        expect(await asked(alex, sam.username)).toBe('accepted');
        expect(await friendsOf(sam)).toEqual([alex.userId]);
        expect(await outgoing(sam)).toEqual([]);
    });

    it('by email never say whose it is, even a friend’s', async () => {
        // Someone who asked first isn't given away by their email.
        await asked(sam, alex.username);
        expect(await asked(alex, sam.email)).toBe('sent');
        expect(await friendsOf(alex)).toEqual([]);
        await expectDone(answer(alex, sam, 'accept'));
        await expectError(
            await ask(sam, alex.username),
            409,
            'already_friends',
        );
        expect(await asked(sam, alex.email)).toBe('sent');
        expect(await incoming(alex)).toEqual([]);
    });

    it('list someone who asked twice once', async () => {
        await asked(sam, alex.username);
        await asked(sam, alex.email);
        await asked(kit, alex.username);
        expect(await incoming(alex)).toEqual([kit.userId, sam.userId]);
        await expectDone(answer(alex, sam, 'accept'));
        expect(await incoming(alex)).toEqual([kit.userId]);
    });

    it('expire', async () => {
        await asked(sam, alex.username);
        const old = new Date(
            Date.now() - (FRIEND_REQUEST_DAYS * 24 + 1) * 3_600_000,
        ).toISOString();
        await db.update(friendRequests).set({ createdAt: old });
        expect(await incoming(alex)).toEqual([]);
        expect(await outgoing(sam)).toEqual([]);
        await expectNotFound(answer(alex, sam, 'accept'));
        expect(await asked(sam, alex.username)).toBe('sent');
        expect(await db.$count(friendRequests)).toBe(1);
    });

    it('are limited per day, cancelled ones included', async () => {
        for (let i = 0; i < FRIEND_REQUESTS_PER_DAY; i += 1) {
            await asked(sam, `nobody_${i}`);
        }
        const [first] = (await requests(sam)).outgoing;
        await expectDone(send('DELETE', `/friends/requests/${first?.id}`, sam));
        await expectError(
            await ask(sam, alex.username),
            429,
            'friend_request_limit',
        );
        expect(await asked(kit, alex.username)).toBe('sent');
    });

    it('refuse yourself and what is no name at all', async () => {
        await expectError(await ask(sam, sam.username), 400, 'friend_is_you');
        await expectError(await ask(sam, sam.email), 400, 'friend_is_you');
        await expectError(await ask(sam, 'sam walker'), 400, 'invalid_request');
    });
});

describe('unfriending', () => {
    it('ends the shares both ways, and only between the two', async () => {
        await makeFriends(sam, alex);
        await makeFriends(sam, kit);
        await share(sam, alex);
        await share(alex, sam);
        await share(sam, kit);
        await expectNotFound(send('DELETE', `/friends/${alex.userId}`, kit));
        expect(await shareCount()).toBe(3);
        await expectDone(send('DELETE', `/friends/${alex.userId}`, sam));
        expect(await friendsOf(alex)).toEqual([]);
        expect(await friendsOf(sam)).toEqual([kit.userId]);
        expect(await shareCount()).toBe(1);
        await expectNotFound(send('DELETE', `/friends/${alex.userId}`, sam));
    });
});

describe('blocking', () => {
    it('ends a friendship and its shares, silently', async () => {
        await makeFriends(sam, alex);
        await share(sam, alex);
        await share(alex, sam);
        await expectDone(block(sam, alex));
        await expectDone(block(sam, alex));
        expect(await shareCount()).toBe(0);
        expect(await friendsOf(sam)).toEqual([]);
        expect(await friendsOf(alex)).toEqual([]);
        expect(await blockedBy(sam)).toEqual([alex.userId]);
        expect(await blockedBy(alex)).toEqual([]);

        // Asking again looks like asking anyone, and reaches nobody.
        expect(await asked(alex, sam.username)).toBe('sent');
        expect(await outgoing(alex)).toEqual([sam.username]);
        expect(await incoming(sam)).toEqual([]);
        await expectError(await ask(sam, alex.username), 409, 'blocked_by_you');
    });

    it('stops a request, which its sender still sees as pending', async () => {
        await asked(alex, sam.username);
        await expectDone(block(sam, alex));
        expect(await incoming(sam)).toEqual([]);
        expect(await outgoing(alex)).toEqual([sam.username]);
        await expectNotFound(answer(sam, alex, 'accept'));
    });

    it('is undone only by whoever blocked', async () => {
        await makeFriends(sam, alex);
        await expectDone(block(sam, alex));
        // Not by the blocked person, who isn't told there's a block either.
        await expectNotFound(send('DELETE', `/blocks/${sam.userId}`, alex));
        await expectNotFound(block(alex, sam));
        await expectNotFound(send('DELETE', `/friends/${sam.userId}`, alex));
        expect(await blockedBy(sam)).toEqual([alex.userId]);

        await expectDone(send('DELETE', `/blocks/${alex.userId}`, sam));
        expect(await blockedBy(sam)).toEqual([]);
        expect(await friendsOf(sam)).toEqual([]);
        await makeFriends(alex, sam);
        expect(await friendsOf(sam)).toEqual([alex.userId]);
        await expectNotFound(send('DELETE', `/blocks/${alex.userId}`, sam));
        expect(await friendsOf(sam)).toEqual([alex.userId]);
    });

    it('needs someone the user has dealt with', async () => {
        await expectNotFound(block(sam, kit));
        await expectNotFound(send('POST', `/blocks/${newId()}`, sam));
        // Having asked them doesn't show who they are.
        await asked(sam, kit.username);
        await expectNotFound(block(sam, kit));
    });
});

describe('a friend’s photo', () => {
    it('is seen by friends, and by who they ask', async () => {
        const key = `photos/${alex.userId}/avatar-test`;
        await db
            .update(users)
            .set({ avatarKey: key })
            .where(eq(users.id, alex.userId));
        await env.PHOTOS.put(key, 'photo', {
            httpMetadata: { contentType: 'image/webp' },
        });
        const see = async (by: Person) => {
            const res = await send('GET', `/users/${alex.userId}/avatar`, by);
            await res.arrayBuffer();
            return res.status;
        };
        expect(await see(sam)).toBe(404);
        // Asking them isn't enough; being asked by them is.
        await asked(sam, alex.username);
        expect(await see(sam)).toBe(404);
        await asked(alex, kit.username);
        expect(await see(kit)).toBe(200);
        await expectDone(answer(alex, sam, 'accept'));
        expect(await see(sam)).toBe(200);
        await expectDone(block(alex, sam));
        expect(await see(sam)).toBe(404);
    });
});

describe('signed out', () => {
    it('is refused everywhere', async () => {
        const id = newId();
        for (const [method, path] of [
            ['GET', '/friends'],
            ['GET', '/friends/requests'],
            ['POST', '/friends/requests'],
            ['POST', `/friends/requests/${id}/accept`],
            ['POST', `/friends/requests/${id}/decline`],
            ['DELETE', `/friends/requests/${id}`],
            ['DELETE', `/friends/${id}`],
            ['GET', '/blocks'],
            ['POST', `/blocks/${id}`],
            ['DELETE', `/blocks/${id}`],
        ] as const) {
            await expectError(await send(method, path), 401, 'unauthorized');
        }
    });
});

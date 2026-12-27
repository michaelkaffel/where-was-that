import { type ActivityEvent, activityPageSchema, newId } from '@wwt/shared';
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
    activityEvents,
    categories,
    friendRequests,
    friendships,
    invites,
    places,
    users,
} from '../db/schema';

// The activity feed: what each person sees, and never sees (DESIGN.md,
// Dashboard).

const signedIn = userFactory({ ipPrefix: '198.18.14', emailPrefix: 'feed' });

type Person = SignedInUser & { username: string };

const person = async (username: string): Promise<Person> => {
    const user = await signedIn();
    await db.update(users).set({ username }).where(eq(users.id, user.userId));
    return { ...user, username };
};

let made: Promise<[Person, Person, Person]> | undefined;
let sam: Person;
let alex: Person;
let kit: Person;

beforeEach(async () => {
    // Signing up costs a password hash, so the tests share three people.
    made ??= Promise.all([person('sam_w'), person('alex_r'), person('kit_b')]);
    [sam, alex, kit] = await made;
    await db.delete(friendships);
    await db.delete(friendRequests);
    await db.delete(invites);
    await db.delete(places);
    await db.delete(activityEvents);
});

const page = async (of: Person, query = '') => {
    const res = await send('GET', `/activity${query}`, of);
    expect(res.status).toBe(200);
    return activityPageSchema.parse(await res.json());
};
const line = (event: ActivityEvent) =>
    `${event.actor.username} ${event.type} ${event.type === 'friend_accepted' ? event.friend.username : event.place.title}`;
const feed = async (of: Person, query = '') =>
    (await page(of, query)).items.map(line);

const befriend = async (from: Person, to: Person) => {
    await send('POST', '/friends/requests', {
        ...from,
        body: { to: to.username },
    });
    await send('POST', `/friends/requests/${from.userId}/accept`, to);
};
const addPlace = async (owner: Person, title: string) => {
    const [category] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.ownerId, owner.userId));
    const id = newId();
    const res = await send('POST', '/places', {
        ...owner,
        body: {
            id,
            categoryId: category?.id,
            title,
            lat: 44.42,
            lng: -121.8,
            visitedOn: '2026-07-04',
            capturedAt: '2026-07-04T18:30:00.000Z',
        },
    });
    expect(res.status).toBe(201);
    return id;
};
const share = async (owner: Person, placeId: string, ...to: Person[]) => {
    const res = await send('PUT', `/places/${placeId}/shares`, {
        ...owner,
        body: {
            shares: to.map(({ userId }) => ({ userId, includeNotes: false })),
        },
    });
    expect(res.status).toBe(200);
};

describe('the activity feed', () => {
    it('needs a signed-in user', async () => {
        await expectError(await send('GET', '/activity'), 401, 'unauthorized');
    });

    it('shows a new friendship to the two, and nobody else', async () => {
        await befriend(sam, kit);
        await db.delete(activityEvents);
        await befriend(sam, alex);
        const event = ['alex_r friend_accepted sam_w'];
        expect(await feed(sam)).toEqual(event);
        expect(await feed(alex)).toEqual(event);
        expect(await feed(kit)).toEqual([]);
        // Whoever accepted did it.
        expect(await feed(alex, '?filter=mine')).toEqual(event);
        expect(await feed(sam, '?filter=mine')).toEqual([]);
        expect(await feed(sam, '?filter=friends')).toEqual(event);
    });

    it('has a friendship made by an invite link', async () => {
        const { token } = await (
            await send('POST', '/invites', sam)
        ).json<{
            token: string;
        }>();
        await send('POST', '/invites/accept', { ...alex, body: { token } });
        expect(await feed(sam)).toEqual(['alex_r friend_accepted sam_w']);
    });

    it('shows a friend’s place once shared, not that they added it', async () => {
        await befriend(sam, alex);
        await befriend(sam, kit);
        await db.delete(activityEvents);
        const lake = await addPlace(sam, 'Blue Lake');
        expect(await feed(alex)).toEqual([]);
        await share(sam, lake, alex);
        expect(await feed(alex)).toEqual(['sam_w place_shared Blue Lake']);
        expect(await feed(alex, '?filter=mine')).toEqual([]);
        expect(await feed(kit)).toEqual([]);
        expect(await feed(sam)).toEqual([
            'sam_w place_shared Blue Lake',
            'sam_w place_added Blue Lake',
        ]);
        expect(await feed(sam, '?filter=friends')).toEqual([]);
    });

    it('never hints that a place was shared with someone else too', async () => {
        await befriend(sam, alex);
        await befriend(sam, kit);
        await db.delete(activityEvents);
        const lake = await addPlace(sam, 'Blue Lake');
        await share(sam, lake, alex);
        await new Promise((resolve) => setTimeout(resolve, 5));
        await share(sam, lake, alex, kit);
        expect(await feed(alex)).toHaveLength(1);
        expect(await feed(kit)).toHaveLength(1);
        expect((await page(alex)).items[0]?.id).not.toBe(
            (await page(kit)).items[0]?.id,
        );
    });

    it('drops a place that’s no longer shared, or was deleted', async () => {
        await befriend(sam, alex);
        await db.delete(activityEvents);
        const [lake, ridge] = [
            await addPlace(sam, 'Blue Lake'),
            await addPlace(sam, 'The Ridge'),
        ];
        await share(sam, lake, alex);
        await share(sam, ridge, alex);
        expect(await feed(alex)).toHaveLength(2);
        await share(sam, lake);
        await send('DELETE', `/places/${ridge}`, sam);
        expect(await feed(alex)).toEqual([]);
        expect(await feed(sam)).toEqual([
            'sam_w place_shared Blue Lake',
            'sam_w place_added Blue Lake',
        ]);
    });

    it.each([
        ['unfriending', 'DELETE', '/friends/'],
        ['blocking', 'POST', '/blocks/'],
    ])('forgets a friendship after %s', async (_, method, path) => {
        await befriend(sam, alex);
        await send(method, `${path}${alex.userId}`, sam);
        expect(await feed(sam)).toEqual([]);
        expect(await feed(alex)).toEqual([]);
    });

    it('comes a page at a time', async () => {
        for (const title of ['One', 'Two', 'Three']) await addPlace(sam, title);
        const first = await page(sam, '?limit=2');
        expect(first.items.map(line)).toEqual([
            'sam_w place_added Three',
            'sam_w place_added Two',
        ]);
        const last = await page(
            sam,
            `?limit=2&before=${first.nextCursor ?? ''}`,
        );
        expect(last.items.map(line)).toEqual(['sam_w place_added One']);
        expect(last.nextCursor).toBeNull();
    });

    it('dates nothing before the user joined', async () => {
        await befriend(sam, alex);
        const [{ joined } = { joined: '' }] = await db
            .select({ joined: users.createdAt })
            .from(users)
            .where(eq(users.id, sam.userId));
        await db
            .update(activityEvents)
            .set({ createdAt: '2020-01-01T00:00:00.000Z' });
        expect((await page(sam)).items[0]?.createdAt).toBe(joined);
    });

    it('refuses a filter it doesn’t know', async () => {
        await expectError(
            await send('GET', '/activity?filter=everyone', sam),
            400,
            'invalid_request',
        );
    });
});

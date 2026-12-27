import {
    newId,
    placeSchema,
    type PlaceShare,
    placeShareListSchema,
    PLAN_LIMITS,
    type SharedPlace,
    sharedPlaceListSchema,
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
    activityEvents,
    categories,
    friendships,
    notes,
    notifications,
    places,
    placeShares,
    users,
} from '../db/schema';
import { pairOf } from '../db/friends';
import { storePhoto } from '../photos/storage';

// Sharing a place, and what a friend can then see (DESIGN.md, Friends and
// sharing).

const { TEST_JPEG } = env as typeof env & { TEST_JPEG: ArrayBuffer };

const signedIn = userFactory({ ipPrefix: '198.18.11', emailPrefix: 'share' });

let made: Promise<[SignedInUser, SignedInUser, SignedInUser]> | undefined;
let sam: SignedInUser;
let alex: SignedInUser;
let kit: SignedInUser;
let placeId: string;

const befriend = (a: SignedInUser, b: SignedInUser) =>
    db.insert(friendships).values({
        ...pairOf(a.userId, b.userId),
        requestedBy: a.userId,
        status: 'accepted',
        acceptedAt: '2026-12-26T12:00:00.000Z',
    });

const addPlace = async (
    owner: SignedInUser,
    imageKey: string | null = null,
) => {
    const [category] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.ownerId, owner.userId))
        .orderBy(categories.sortOrder);
    const id = newId();
    await db.insert(places).values({
        id,
        ownerId: owner.userId,
        categoryId: category?.id ?? '',
        title: 'Suttle Lake',
        description: 'Site 12.',
        lat: 44.42,
        lng: -121.8,
        addressText: 'Sisters, Oregon',
        visitedOn: '2026-07-04',
        imageKey,
        capturedAt: '2026-07-04T18:30:00.000Z',
    });
    return id;
};

const addNote = (body: string, day: string) =>
    db.insert(notes).values({
        id: newId(),
        placeId,
        authorId: sam.userId,
        body,
        capturedAt: `2026-07-${day}T12:00:00.000Z`,
    });

beforeEach(async () => {
    // Signing up costs a password hash, so the tests share three people:
    // Sam is friends with Alex and Kit, who don't know each other.
    made ??= Promise.all([signedIn(), signedIn(), signedIn()]);
    [sam, alex, kit] = await made;
    await db.delete(places);
    await db.delete(friendships);
    await db.delete(notifications);
    await db.delete(activityEvents);
    await befriend(sam, alex);
    await befriend(kit, sam);
    placeId = await addPlace(sam);
});

/** Friends to share with; `true` includes the notes. */
const setShares = (
    by: SignedInUser,
    withWhom: [SignedInUser, boolean][],
    id = placeId,
) =>
    send('PUT', `/places/${id}/shares`, {
        ...by,
        body: {
            shares: withWhom.map(([{ userId }, includeNotes]) => ({
                userId,
                includeNotes,
            })),
        },
    });

const share = async (
    ...withWhom: [SignedInUser, boolean][]
): Promise<PlaceShare[]> => {
    const res = await setShares(sam, withWhom);
    expect(res.status).toBe(200);
    return placeShareListSchema.parse(await res.json()).shares;
};

const sharedWith = async (user: SignedInUser): Promise<SharedPlace[]> => {
    const res = await send('GET', '/shared', user);
    expect(res.status).toBe(200);
    return sharedPlaceListSchema.parse(await res.json()).places;
};

const noticesFor = (user: SignedInUser) =>
    db
        .select({ id: notifications.id, placeId: notifications.placeId })
        .from(notifications)
        .where(eq(notifications.userId, user.userId));

describe('sharing a place', () => {
    it('shows a friend the place, and nothing it shouldn’t', async () => {
        await share([alex, false]);
        const res = await send('GET', '/shared', alex);
        const { places: listed } = await res.json<{ places: object[] }>();
        // Read before the schema drops what it doesn't know.
        expect(listed).toEqual([
            {
                id: placeId,
                owner: expect.objectContaining({ id: sam.userId }) as unknown,
                categoryName: 'Campsites',
                title: 'Suttle Lake',
                description: 'Site 12.',
                lat: 44.42,
                lng: -121.8,
                visitedOn: '2026-07-04',
                imageKey: null,
                isFavorite: false,
                notes: null,
                sharedAt: expect.any(String) as unknown,
            },
        ]);
        expect(JSON.stringify(listed)).not.toMatch(/@example|Sisters/);
        expect(await sharedWith(kit)).toEqual([]);
        // Never listed among their own.
        const own = await send('GET', '/places', alex);
        expect(await own.json()).toEqual({ places: [] });
    });

    it('includes the notes only for the friends chosen', async () => {
        await addNote('Osprey by the dock.', '05');
        await addNote('Quiet on weekdays.', '06');
        const shares = await share([alex, true], [kit, false]);
        expect(
            shares.map(({ user, includeNotes }) => [user.id, includeNotes]),
        ).toEqual(
            expect.arrayContaining([
                [alex.userId, true],
                [kit.userId, false],
            ]),
        );
        const [forAlex] = await sharedWith(alex);
        expect(forAlex?.notes?.map(({ body }) => body)).toEqual([
            'Quiet on weekdays.',
            'Osprey by the dock.',
        ]);
        expect((await sharedWith(kit))[0]?.notes).toBeNull();

        await share([alex, false], [kit, true]);
        expect((await sharedWith(alex))[0]?.notes).toBeNull();
        expect((await sharedWith(kit))[0]?.notes).toHaveLength(2);
    });

    it('takes access away from anyone left out', async () => {
        await share([alex, true], [kit, true]);
        await share([kit, true]);
        expect(await sharedWith(alex)).toEqual([]);
        expect(await sharedWith(kit)).toHaveLength(1);
        expect(await share()).toEqual([]);
        expect(await sharedWith(kit)).toEqual([]);
    });

    it('tells each friend once, and forgets it when sharing stops', async () => {
        await share([alex, false]);
        const [first] = await noticesFor(alex);
        expect(first?.placeId).toBe(placeId);
        await share([alex, true], [kit, false]);
        // Not again for a change of notes.
        expect(await noticesFor(alex)).toEqual([first]);
        expect(await noticesFor(kit)).toHaveLength(1);
        expect(await noticesFor(sam)).toEqual([]);
        await share([kit, false]);
        expect(await noticesFor(alex)).toEqual([]);
        expect(await noticesFor(kit)).toHaveLength(1);
    });

    it('records an event at the moment of the shares it’s about', async () => {
        await share([alex, false]);
        await share([alex, true]);
        const events = await db.select().from(activityEvents);
        expect(events).toMatchObject([
            { actorId: sam.userId, type: 'place_shared', placeId },
        ]);
        const [row] = await db.select().from(placeShares);
        expect(events[0]?.createdAt).toBe(row?.sharedAt);
    });

    it('is only with friends, all or none', async () => {
        const stranger = { cookie: '', userId: newId() };
        await expectError(
            await setShares(sam, [
                [alex, false],
                [stranger, false],
            ]),
            409,
            'not_friends',
        );
        await expectError(
            await setShares(sam, [[sam, false]]),
            409,
            'not_friends',
        );
        expect(await sharedWith(alex)).toEqual([]);
        await send('POST', `/blocks/${alex.userId}`, sam);
        await expectError(
            await setShares(sam, [[alex, false]]),
            409,
            'not_friends',
        );
    });

    it('ends when either unfriends or blocks the other', async () => {
        await share([alex, true], [kit, true]);
        await send('DELETE', `/friends/${sam.userId}`, alex);
        expect(await sharedWith(alex)).toEqual([]);
        await send('POST', `/blocks/${kit.userId}`, sam);
        expect(await sharedWith(kit)).toEqual([]);
        expect(await db.select().from(placeShares)).toEqual([]);
        expect(await noticesFor(alex)).toEqual([]);
    });

    it('is for the owner to see and set', async () => {
        await share([alex, true]);
        const path = `/places/${placeId}/shares`;
        await expectError(await send('GET', path, alex), 404, 'not_found');
        await expectError(
            await setShares(alex, [[sam, true]]),
            404,
            'not_found',
        );
        await expectError(await send('GET', path), 401, 'unauthorized');
        await expectError(
            await send('PUT', path, { body: { shares: [] } }),
            401,
            'unauthorized',
        );
        expect(await sharedWith(alex)).toHaveLength(1);
    });

    it('works with more friends than D1 takes values', async () => {
        const crowd = Array.from({ length: 120 }, () => ({
            cookie: '',
            userId: newId(),
        }));
        for (const [index, each] of crowd.entries()) {
            await db.insert(users).values({
                id: each.userId,
                email: `crowd-${index}@example.com`,
                username: `crowd_${index}`,
                displayName: `Crowd ${index}`,
            });
            await befriend(sam, each);
        }
        const all = crowd.map((each): [SignedInUser, boolean] => [each, true]);
        expect(await share(...all)).toHaveLength(120);
        const told = await db.select().from(notifications);
        expect(new Set(told.map(({ userId }) => userId)).size).toBe(120);
        expect(await share(...all.slice(0, 110))).toHaveLength(110);
    });
});

describe('a place shared with me', () => {
    it('can be looked at, but not changed', async () => {
        await share([alex, true]);
        const own = `/places/${placeId}`;
        for (const [method, path, body] of [
            ['GET', own, undefined],
            ['PATCH', own, { title: 'Mine now' }],
            ['DELETE', own, undefined],
            ['GET', `${own}/notes`, undefined],
            [
                'POST',
                `${own}/notes`,
                {
                    id: newId(),
                    body: 'Hi',
                    capturedAt: '2026-07-04T18:30:00.000Z',
                },
            ],
            ['DELETE', `${own}/photo`, undefined],
        ] as const) {
            await expectError(
                await send(method, path, { ...alex, body }),
                404,
                'not_found',
            );
        }
        expect((await sharedWith(alex))[0]?.title).toBe('Suttle Lake');
    });

    it('has its own star for each person', async () => {
        await share([alex, false]);
        const star = (by: SignedInUser | object, isFavorite = true) =>
            send('PUT', `/shared/${placeId}/favorite`, {
                ...by,
                body: { isFavorite },
            });
        expect((await star(alex)).status).toBe(204);
        expect((await sharedWith(alex))[0]?.isFavorite).toBe(true);
        const mine = await send('GET', `/places/${placeId}`, sam);
        expect(await mine.json()).toMatchObject({ isFavorite: false });
        await star(alex, false);
        expect((await sharedWith(alex))[0]?.isFavorite).toBe(false);
        await expectError(await star(kit), 404, 'not_found');
        await expectError(await star({}), 401, 'unauthorized');
    });

    it('shows its photo only while it’s shared', async () => {
        const file = { bytes: TEST_JPEG, type: 'image/jpeg' } as const;
        const imageKey = await storePhoto(env.PHOTOS, sam.userId, {
            display: file,
            thumbnail: file,
        });
        placeId = await addPlace(sam, imageKey);
        const photo = (by: { cookie?: string }, size = 'display') =>
            send('GET', `/shared/${placeId}/photo/${size}`, by);
        await expectError(await photo(alex), 404, 'not_found');
        await share([alex, false]);
        for (const size of ['display', 'thumbnail']) {
            const res = await photo(alex, size);
            expect(res.status).toBe(200);
            expect((await res.arrayBuffer()).byteLength).toBe(
                TEST_JPEG.byteLength,
            );
        }
        await expectError(await photo(alex, 'huge'), 404, 'not_found');
        await expectError(await photo(kit), 404, 'not_found');
        await expectError(await photo({}), 401, 'unauthorized');
        await share();
        await expectError(await photo(alex), 404, 'not_found');
    });

    it('can be removed by the person it’s shared with, only for them', async () => {
        await share([alex, false], [kit, false]);
        const remove = (by: { cookie?: string }) =>
            send('DELETE', `/shared/${placeId}`, by);
        expect((await remove(alex)).status).toBe(204);
        expect(await sharedWith(alex)).toEqual([]);
        expect(await noticesFor(alex)).toEqual([]);
        expect(await sharedWith(kit)).toHaveLength(1);
        expect(await noticesFor(kit)).toHaveLength(1);
        // The owner sees it, and can share it again.
        const list = await send('GET', `/places/${placeId}/shares`, sam);
        const { shares } = placeShareListSchema.parse(await list.json());
        expect(shares.map(({ user }) => user.id)).toEqual([kit.userId]);
        await expectError(await remove(alex), 404, 'not_found');
        await expectError(await remove(sam), 404, 'not_found');
        await expectError(await remove({}), 401, 'unauthorized');
        await share([alex, false], [kit, false]);
        expect(await sharedWith(alex)).toHaveLength(1);
    });

    it('needs signing in', async () => {
        await expectError(await send('GET', '/shared'), 401, 'unauthorized');
    });
});

describe('saving a copy', () => {
    const copy = async (
        by: { cookie?: string; userId?: string },
        {
            id = newId(),
            categoryOf = alex,
            of = placeId,
            removeShared = false,
        } = {},
    ) => {
        const [category] = await db
            .select({ id: categories.id })
            .from(categories)
            .where(eq(categories.ownerId, categoryOf.userId));
        return send('POST', `/shared/${of}/copy`, {
            ...by,
            body: { id, categoryId: category?.id, removeShared },
        });
    };
    const placesOf = async ({ userId }: SignedInUser) =>
        db.select().from(places).where(eq(places.ownerId, userId));

    it('makes it theirs, without the notes or the address', async () => {
        await addNote('Osprey by the dock.', '05');
        await share([alex, true]);
        const id = newId();
        const res = await copy(alex, { id });
        expect(res.status).toBe(201);
        expect(placeSchema.parse(await res.json())).toMatchObject({
            id,
            ownerId: alex.userId,
            title: 'Suttle Lake',
            description: 'Site 12.',
            lat: 44.42,
            lng: -121.8,
            visitedOn: '2026-07-04',
            addressText: null,
            imageKey: null,
            isFavorite: false,
            copiedFromPlaceId: placeId,
        });
        const list = await send('GET', `/places/${id}/notes`, alex);
        expect(await list.json()).toEqual({ notes: [] });
        // Theirs to change, and the original isn't touched.
        await send('PATCH', `/places/${id}`, {
            ...alex,
            body: { title: 'Our lake' },
        });
        expect((await placesOf(sam))[0]?.title).toBe('Suttle Lake');
    });

    it('keeps its own photo when the sharing and the original end', async () => {
        const file = { bytes: TEST_JPEG, type: 'image/jpeg' } as const;
        const imageKey = await storePhoto(env.PHOTOS, sam.userId, {
            display: file,
            thumbnail: file,
        });
        placeId = await addPlace(sam, imageKey);
        await share([alex, false]);
        const id = newId();
        await copy(alex, { id });
        const [kept] = await placesOf(alex);
        expect(kept?.imageKey).toMatch(new RegExp(`^photos/${alex.userId}/`));

        await send('DELETE', `/friends/${sam.userId}`, alex);
        await send('DELETE', `/places/${placeId}`, sam);
        for (const size of ['display', 'thumbnail']) {
            const res = await send('GET', `/places/${id}/photo/${size}`, alex);
            expect(res.status).toBe(200);
            expect((await res.arrayBuffer()).byteLength).toBe(
                TEST_JPEG.byteLength,
            );
        }
        expect((await placesOf(alex))[0]?.copiedFromPlaceId).toBeNull();
    });

    it('is saved once however often it’s sent', async () => {
        await share([alex, false]);
        const id = newId();
        const [first, second] = await Promise.all([
            copy(alex, { id }),
            copy(alex, { id }),
        ]);
        expect([first.status, second.status].sort()).toEqual([200, 201]);
        // Even once it's no longer shared.
        await share();
        expect((await copy(alex, { id })).status).toBe(200);
        expect(await placesOf(alex)).toHaveLength(1);
    });

    it('can take the original out of Shared with me', async () => {
        await share([alex, true], [kit, true]);
        const id = newId();
        const res = await copy(alex, { id, removeShared: true });
        expect(res.status).toBe(201);
        expect(await placesOf(alex)).toHaveLength(1);
        expect(await sharedWith(alex)).toEqual([]);
        expect(await sharedWith(kit)).toHaveLength(1);
        // A retry whose first try copied but didn't get to removing.
        await share([alex, true]);
        await copy(alex, { id, removeShared: true });
        expect(await sharedWith(alex)).toEqual([]);
        expect(await placesOf(alex)).toHaveLength(1);
    });

    it('leaves the original shared when the copy is refused', async () => {
        await share([alex, true]);
        await expectError(
            await copy(alex, { categoryOf: sam, removeShared: true }),
            404,
            'category_not_found',
        );
        expect(await sharedWith(alex)).toHaveLength(1);
    });

    it('is refused to anyone it isn’t shared with', async () => {
        await share([alex, false]);
        await expectError(
            await copy(kit, { categoryOf: kit }),
            404,
            'not_found',
        );
        await expectError(await copy({}), 401, 'unauthorized');
        await share();
        await expectError(await copy(alex), 404, 'not_found');
        expect(await placesOf(alex)).toEqual([]);
    });

    it('goes only in the user’s own category, under a free id', async () => {
        await share([alex, false]);
        await expectError(
            await copy(alex, { categoryOf: sam }),
            404,
            'category_not_found',
        );
        await expectError(await copy(alex, { id: placeId }), 409, 'id_taken');
        expect(await placesOf(alex)).toEqual([]);
    });

    it('counts toward the plan’s places', async () => {
        await share([alex, false]);
        for (let each = 0; each < PLAN_LIMITS.free.places; each++) {
            await addPlace(alex);
        }
        await expectError(await copy(alex), 403, 'plan_limit');
    });
});

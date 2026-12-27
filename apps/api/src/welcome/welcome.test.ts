import {
    activityPageSchema,
    newId,
    notificationPageSchema,
    type Place,
    type SharedPlace,
    sharedPlaceListSchema,
} from '@wwt/shared';
import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { expectError, send, userFactory } from '../../test/api-client';
import { db } from '../../test/auth-client';
import {
    activityEvents,
    categories,
    friendRequests,
    notifications,
    placeShares,
    users,
} from '../db/schema';
import { WELCOME_FRIEND_ID } from '../db/welcome';
import {
    type WelcomeContent,
    welcomeContent,
    welcomeContentSchema,
} from './content';
import { seedStatements } from './seed';

// The welcome friend: seeding it, and what a new account starts with
// (DESIGN.md, Friends and sharing). The places here are made up.

const { TEST_JPEG } = env as typeof env & { TEST_JPEG: ArrayBuffer };

const signedIn = userFactory({ ipPrefix: '198.18.13', emailPrefix: 'welcome' });

/** As the script runs them: text values, in one batch. */
const seed = async (content: WelcomeContent) => {
    const d1 = env.DB;
    await d1.batch(
        seedStatements(db, content).map(({ sql, params }) =>
            d1.prepare(sql).bind(...params),
        ),
    );
};

const place = (title: string, category = 'Hikes') => ({
    id: newId(),
    category,
    title,
    description: `About ${title}.`,
    lat: 44.42,
    lng: -121.8,
    visitedOn: '2026-07-04',
    imageKey: `seed/welcome/${title.toLowerCase()}`,
    notes: [{ id: newId(), body: `${title} note`, writtenOn: '2026-07-05' }],
});

const falls = place('Falls');
const lake = place('Lake', 'Swimming holes');
const content: WelcomeContent = {
    displayName: 'Michael',
    username: 'wherewasthat',
    avatarKey: 'seed/welcome/michael',
    places: [falls, lake],
};

beforeAll(() => seed(content));

const sharedWith = async (cookie: string): Promise<SharedPlace[]> =>
    sharedPlaceListSchema.parse(
        await (await send('GET', '/shared', { cookie })).json(),
    ).places;

const titles = async (cookie: string) =>
    (await sharedWith(cookie)).map(({ title }) => title).sort();

const noticesOf = async (cookie: string) =>
    notificationPageSchema.parse(
        await (await send('GET', '/notifications', { cookie })).json(),
    ).items;

/** Stands in for the built app's files, which API tests don't have. */
const serveAssets = (
    respond = () =>
        new Response(TEST_JPEG, { headers: { 'content-type': 'image/webp' } }),
) => {
    const fetch = vi.fn<(url: string) => Promise<Response>>(() =>
        Promise.resolve(respond()),
    );
    Object.assign(env, { ASSETS: { fetch } });
    return fetch;
};

describe('a new account', () => {
    it('starts as a friend, with the places, notes and notifications', async () => {
        const { cookie } = await signedIn();
        const { friends } = await (
            await send('GET', '/friends', { cookie })
        ).json<{ friends: { user: { id: string; username: string } }[] }>();
        expect(friends.map(({ user }) => user)).toEqual([
            {
                id: WELCOME_FRIEND_ID,
                username: 'wherewasthat',
                displayName: 'Michael',
                avatarKey: 'seed/welcome/michael',
            },
        ]);
        expect(friends[0]).toMatchObject({ isWelcome: true });
        const shared = await sharedWith(cookie);
        expect(shared).toHaveLength(2);
        expect(shared.find(({ id }) => id === lake.id)).toMatchObject({
            title: 'Lake',
            categoryName: 'Swimming holes',
            lat: 44.42,
            notes: [{ body: 'Lake note' }],
        });
        const notices = await noticesOf(cookie);
        expect(notices).toHaveLength(2);
        expect(notices[0]).toMatchObject({
            type: 'place_shared',
            readAt: null,
        });
    });

    it('is shared with at the time of the event, for the activity feed', async () => {
        const { userId } = await signedIn();
        const rows = await db
            .select({
                sharedAt: placeShares.sharedAt,
                happenedAt: activityEvents.createdAt,
            })
            .from(placeShares)
            .innerJoin(
                activityEvents,
                eq(activityEvents.placeId, placeShares.placeId),
            )
            .where(eq(placeShares.sharedWithUserId, userId));
        expect(rows).toHaveLength(2);
        for (const { sharedAt, happenedAt } of rows) {
            expect(sharedAt).toBe(happenedAt);
        }
    });

    it('has the places in its activity, dated from when it joined', async () => {
        const { cookie, userId } = await signedIn();
        const { items } = activityPageSchema.parse(
            await (await send('GET', '/activity', { cookie })).json(),
        );
        expect(items.map(({ type }) => type)).toEqual([
            'place_shared',
            'place_shared',
        ]);
        const [user] = await db
            .select({ createdAt: users.createdAt })
            .from(users)
            .where(eq(users.id, userId));
        expect(items[0]?.createdAt).toBe(user?.createdAt);
    });

    it('still works where there is none', async () => {
        await db.delete(users).where(eq(users.id, WELCOME_FRIEND_ID));
        const { cookie } = await signedIn();
        expect(await sharedWith(cookie)).toEqual([]);
        await seed(content);
        expect(await sharedWith(cookie)).toEqual([]);
    });
});

describe('the photos', () => {
    it('come from the app’s files, for friends only', async () => {
        const { cookie } = await signedIn();
        const fetched = serveAssets();
        const res = await send('GET', `/shared/${falls.id}/photo/display`, {
            cookie,
        });
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toBe('image/webp');
        expect((await res.arrayBuffer()).byteLength).toBe(TEST_JPEG.byteLength);
        expect(
            (
                await send('GET', `/users/${WELCOME_FRIEND_ID}/avatar`, {
                    cookie,
                })
            ).status,
        ).toBe(200);
        expect(fetched.mock.calls.map(([url]) => url)).toEqual([
            'https://assets.local/seed/welcome/falls/display.webp',
            'https://assets.local/seed/welcome/michael.webp',
        ]);

        await send('DELETE', `/friends/${WELCOME_FRIEND_ID}`, { cookie });
        for (const path of [
            `/shared/${falls.id}/photo/display`,
            `/users/${WELCOME_FRIEND_ID}/avatar`,
        ]) {
            await expectError(
                await send('GET', path, { cookie }),
                404,
                'not_found',
            );
        }
        expect(fetched).toHaveBeenCalledTimes(2);
    });

    it('answer 404 when the file is missing, not the app’s page', async () => {
        const { cookie } = await signedIn();
        serveAssets(
            () =>
                new Response('<!doctype html>', {
                    headers: { 'content-type': 'text/html' },
                }),
        );
        await expectError(
            await send('GET', `/shared/${falls.id}/photo/display`, { cookie }),
            404,
            'not_found',
        );
    });

    it('are copied to the user’s own when they save a place', async () => {
        const { cookie, userId } = await signedIn();
        serveAssets();
        const [category] = await db
            .select({ id: categories.id })
            .from(categories)
            .where(eq(categories.ownerId, userId));
        const res = await send('POST', `/shared/${falls.id}/copy`, {
            cookie,
            body: { id: newId(), categoryId: category?.id },
        });
        expect(res.status).toBe(201);
        const { imageKey } = await res.json<Place>();
        expect(imageKey).toMatch(new RegExp(`^photos/${userId}/`));
        expect(await env.PHOTOS.head(`${imageKey}/display`)).not.toBeNull();
    });
});

it('can’t be shared with, since nobody would see it', async () => {
    const { cookie, userId } = await signedIn();
    const [category] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.ownerId, userId));
    const id = newId();
    await send('POST', '/places', {
        cookie,
        body: {
            id,
            categoryId: category?.id,
            title: 'My own',
            lat: 44,
            lng: -121,
            visitedOn: '2026-07-04',
            capturedAt: '2026-07-04T12:00:00.000Z',
        },
    });
    await expectError(
        await send('PUT', `/places/${id}/shares`, {
            cookie,
            body: {
                shares: [{ userId: WELCOME_FRIEND_ID, includeNotes: false }],
            },
        }),
        409,
        'not_friends',
    );
});

describe('leaving', () => {
    it('ends the shares, and asking again reaches nobody', async () => {
        const { cookie, userId } = await signedIn();
        const left = await send('DELETE', `/friends/${WELCOME_FRIEND_ID}`, {
            cookie,
        });
        expect(left.status).toBe(204);
        expect(await sharedWith(cookie)).toEqual([]);
        expect(await noticesOf(cookie)).toEqual([]);
        await send('POST', '/friends/requests', {
            cookie,
            body: { to: 'wherewasthat' },
        });
        const [request] = await db
            .select({ recipientId: friendRequests.recipientId })
            .from(friendRequests)
            .where(eq(friendRequests.senderId, userId));
        expect(request).toEqual({ recipientId: null });
    });

    it('can be a block', async () => {
        const { cookie } = await signedIn();
        const res = await send('POST', `/blocks/${WELCOME_FRIEND_ID}`, {
            cookie,
        });
        expect(res.status).toBe(204);
        expect(await sharedWith(cookie)).toEqual([]);
    });
});

describe('seeding again', () => {
    it('changes nothing when the content hasn’t', async () => {
        const { cookie } = await signedIn();
        await send('DELETE', `/shared/${lake.id}`, { cookie });
        const before = await noticesOf(cookie);
        await seed(content);
        // Not given back what they took off their list.
        expect(await titles(cookie)).toEqual(['Falls']);
        expect(await noticesOf(cookie)).toEqual(before);
        expect(
            await db.$count(
                activityEvents,
                eq(activityEvents.actorId, WELCOME_FRIEND_ID),
            ),
        ).toBe(2);
    });

    it('shares a new place with those still friends, and tells them', async () => {
        const [friend, former] = [await signedIn(), await signedIn()];
        await send('DELETE', `/friends/${WELCOME_FRIEND_ID}`, former);
        const ridge = place('Ridge');
        await seed({ ...content, places: [falls, lake, ridge] });

        expect(await titles(friend.cookie)).toEqual(['Falls', 'Lake', 'Ridge']);
        // The schema checks the ids SQLite made are UUIDv7.
        const notices = await noticesOf(friend.cookie);
        expect(notices).toHaveLength(3);
        expect(notices[0]).toMatchObject({ place: { title: 'Ridge' } });
        expect(await titles(former.cookie)).toEqual([]);
        await seed(content);
    });

    it('updates what changed and removes what’s gone', async () => {
        const { cookie, userId } = await signedIn();
        await seed({
            ...content,
            displayName: 'Mike',
            places: [{ ...falls, title: 'Big Falls', notes: [] }],
        });
        const shared = await sharedWith(cookie);
        expect(shared).toHaveLength(1);
        expect(shared[0]).toMatchObject({
            title: 'Big Falls',
            owner: { displayName: 'Mike' },
            notes: [],
        });
        expect(
            await db
                .select({ placeId: notifications.placeId })
                .from(notifications)
                .where(eq(notifications.userId, userId)),
        ).toEqual([{ placeId: falls.id }]);
        await seed(content);
    });

    it('fails if someone has the username', async () => {
        const { userId } = await signedIn();
        await db
            .update(users)
            .set({ username: 'taken' })
            .where(eq(users.id, userId));
        await expect(seed({ ...content, username: 'taken' })).rejects.toThrow();
    });
});

it('has valid content, each id used once', () => {
    const { places } = welcomeContentSchema.parse(welcomeContent);
    const ids = places.flatMap(({ id, notes }) => [
        id,
        ...notes.map((note) => note.id),
    ]);
    expect(new Set(ids).size).toBe(ids.length);
});

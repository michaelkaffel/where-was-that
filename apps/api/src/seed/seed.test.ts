import {
    DEFAULT_CATEGORY_NAMES,
    friendListSchema,
    newId,
    sharedPlaceListSchema,
} from '@wwt/shared';
import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it } from 'vitest';
import { send, userFactory } from '../../test/api-client';
import { db } from '../../test/auth-client';
import { pairOf } from '../db/friends';
import { categories, friendships } from '../db/schema';
import {
    DEMO_CATEGORY,
    demoAccounts,
    demoFriends,
    demoPlaces,
    demoPlaceSchema,
} from '../demo/content';
import { welcomeFriend } from '../welcome/content';
import { seedStatements } from './account';
import { seedAccountSchema } from './content';

// The real content, seeded as a deploy does. What seeding does is covered in
// ../welcome/welcome.test.ts.

const accounts = [welcomeFriend, ...demoAccounts];

const signedIn = userFactory({ ipPrefix: '198.18.17', emailPrefix: 'seed' });

const seed = async () => {
    const d1 = env.DB;
    await d1.batch(
        accounts
            .flatMap((account) => seedStatements(db, account))
            .map(({ sql, params }) => d1.prepare(sql).bind(...params)),
    );
};

beforeAll(async () => {
    await seed();
    await seed();
});

describe('the content', () => {
    it('is valid, each id, username and email used once', () => {
        for (const account of accounts) seedAccountSchema.parse(account);
        const once = accounts.flatMap(({ id, username, email, places }) => [
            id,
            username,
            email,
            ...places.flatMap((place) => [
                place.id,
                ...place.notes.map((note) => note.id),
            ]),
        ]);
        expect(new Set(once).size).toBe(once.length);
    });

    it('has demo places in every category a demo starts with', () => {
        for (const place of demoPlaces) demoPlaceSchema.parse(place);
        expect(new Set(demoPlaces.map(({ category }) => category))).toEqual(
            new Set([...DEFAULT_CATEGORY_NAMES, DEMO_CATEGORY]),
        );
    });

    it('uses each photo once', () => {
        const keys = [
            ...accounts.flatMap(({ places }) => places),
            ...demoPlaces,
        ].map(({ imageKey }) => imageKey);
        expect(new Set(keys).size).toBe(keys.length);
    });
});

describe('a demo friend', () => {
    it('isn’t found by username, or a friend of new accounts', async () => {
        const { cookie } = await signedIn();
        for (const { username } of demoAccounts) {
            await send('POST', '/friends/requests', {
                cookie,
                body: { to: username },
            });
        }
        const rows = await db.query.friendRequests.findMany();
        expect(rows).toHaveLength(demoAccounts.length);
        expect(rows.every(({ recipientId }) => recipientId === null)).toBe(
            true,
        );
        const { friends } = friendListSchema.parse(
            await (await send('GET', '/friends', { cookie })).json(),
        );
        expect(friends.map(({ user }) => user.id)).toEqual([welcomeFriend.id]);
    });

    it('is an ordinary friend, who can be shared with', async () => {
        const { cookie, userId } = await signedIn();
        const [friend] = demoFriends;
        if (friend === undefined) throw new Error('No demo friends');
        await db.insert(friendships).values({
            ...pairOf(friend.id, userId),
            requestedBy: friend.id,
            status: 'accepted',
            acceptedAt: new Date().toISOString(),
        });

        const { friends } = friendListSchema.parse(
            await (await send('GET', '/friends', { cookie })).json(),
        );
        expect(
            friends.map(({ user, isWelcome }) => [user.id, isWelcome]),
        ).toEqual(
            expect.arrayContaining([
                [friend.id, false],
                [welcomeFriend.id, true],
            ]),
        );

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
        const res = await send('PUT', `/places/${id}/shares`, {
            cookie,
            body: { shares: [{ userId: friend.id, includeNotes: false }] },
        });
        expect(res.ok).toBe(true);
        // Their places aren't shared until a demo starts, so only Michael's.
        const { places } = sharedPlaceListSchema.parse(
            await (await send('GET', '/shared', { cookie })).json(),
        );
        expect(places).toHaveLength(welcomeFriend.places.length);
    });
});

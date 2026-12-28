import {
    activityPageSchema,
    DEFAULT_CATEGORY_NAMES,
    friendListSchema,
    friendRequestsSchema,
    newId,
    notificationPageSchema,
    placeListSchema,
    sharedPlaceListSchema,
} from '@wwt/shared';
import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import {
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vitest';
import { expectError, send, userFactory } from '../../test/api-client';
import { db, LOCAL, sessionCookie } from '../../test/auth-client';
import { CLOSED_TO_DEMOS } from '../auth/demo';
import { listUsers } from '../db/admin';
import { friendRequests, notes, sessions, users } from '../db/schema';
import app from '../index';
import { seedStatements } from '../seed/account';
import { welcomeFriend } from '../welcome/content';
import {
    DEMO_CATEGORY,
    demoAccounts,
    demoFriends,
    demoPlaces,
    demoRequester,
} from './content';

// Demo accounts (DESIGN.md, Demo mode): starting one, what it holds, and the
// walls between it and everyone else. Turnstile's answer is stood in for.

const signedIn = userFactory({ ipPrefix: '198.18.21', emailPrefix: 'demo' });

const DAY_MS = 24 * 60 * 60 * 1000;

let checks: Record<string, unknown>[] = [];
let verdict: () => Response;

beforeAll(async () => {
    const d1 = env.DB;
    await d1.batch(
        [welcomeFriend, ...demoAccounts]
            .flatMap((account) => seedStatements(db, account))
            .map(({ sql, params }) => d1.prepare(sql).bind(...params)),
    );
});

beforeEach(() => {
    checks = [];
    verdict = () => Response.json({ success: true, 'error-codes': [] });
    vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
        const url = input instanceof Request ? input.url : String(input);
        if (
            url !== 'https://challenges.cloudflare.com/turnstile/v0/siteverify'
        ) {
            throw new Error(`Unexpected fetch: ${url}`);
        }
        checks.push(
            JSON.parse(String(init?.body as string)) as Record<string, unknown>,
        );
        return Promise.resolve(verdict());
    });
});

afterEach(() => {
    vi.restoreAllMocks();
});

let ips = 0;
const ask = (body: unknown = { token: 'a-token' }, ip = `198.18.22.${++ips}`) =>
    app.request(
        `${LOCAL}/api/auth/sign-in/demo`,
        {
            method: 'POST',
            body: JSON.stringify(body),
            headers: {
                origin: LOCAL,
                'sec-fetch-site': 'same-origin',
                'content-type': 'application/json',
                'cf-connecting-ip': ip,
            },
        },
        env,
    );

const startDemo = async () => {
    const res = await ask();
    expect(res.status).toBe(200);
    const cookie = sessionCookie(res);
    const session = await (
        await send('GET', '/auth/get-session', { cookie })
    ).json<{ user: { id: string; username: string; email: string } }>();
    return { cookie, ...session.user };
};

const demoCount = async () =>
    (await db.select().from(users).where(eq(users.isDemo, true))).length;

describe('starting a demo', () => {
    it('makes a paid account that ends in 24 hours, and signs in', async () => {
        const before = Date.now();
        const demo = await startDemo();
        const [user] = await db
            .select()
            .from(users)
            .where(eq(users.id, demo.id));
        expect(user).toMatchObject({
            isDemo: true,
            isAdmin: false,
            isSystem: false,
            plan: 'paid',
        });
        expect(user?.email).toMatch(/\.invalid$/);
        const ends = Date.parse(user?.demoExpiresAt ?? '');
        expect(ends).toBeGreaterThanOrEqual(before + DAY_MS);
        expect(ends).toBeLessThan(Date.now() + DAY_MS + 1);
        expect(checks[0]).toMatchObject({
            secret: 'test-only-turnstile-secret',
            response: 'a-token',
        });
    });

    it('gives a session that ends with it, and is never renewed', async () => {
        const res = await ask();
        const cookies = res.headers
            .getSetCookie()
            .map((cookie) => cookie.split(';')[0])
            .join('; ');
        // What the app's own page asks, which renews an ordinary session.
        const { user } = await (
            await send('GET', '/auth/get-session', { cookie: cookies })
        ).json<{ user: { id: string } }>();
        const [session] = await db
            .select()
            .from(sessions)
            .where(eq(sessions.userId, user.id));
        expect(Date.parse(session?.expiresAt ?? '')).toBeLessThan(
            Date.now() + DAY_MS + 1000,
        );
    });

    it('is refused without a person, and makes nothing', async () => {
        const had = await demoCount();
        verdict = () =>
            Response.json({
                success: false,
                'error-codes': ['invalid-input-response'],
            });
        const res = await ask();
        expect(res.status).toBe(403);
        expect(await res.json()).toMatchObject({ code: 'DEMO_CHECK_FAILED' });
        expect((await ask({})).status).toBe(400);
        expect(await demoCount()).toBe(had);
    });

    it.each([
        [
            'a wrong secret',
            () =>
                Response.json({
                    success: false,
                    'error-codes': ['invalid-input-secret'],
                }),
        ],
        ['no usable answer', () => new Response('down', { status: 502 })],
    ])('is unavailable, and logged, on %s', async (_name, answer) => {
        const had = await demoCount();
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        verdict = answer;
        const res = await ask();
        expect(res.status).toBe(503);
        expect(await res.json()).toMatchObject({ code: 'DEMO_UNAVAILABLE' });
        expect(error).toHaveBeenCalled();
        expect(await demoCount()).toBe(had);
    });
});

describe('what a demo holds', () => {
    it('is its own copy of the sample places', async () => {
        const [one, two] = [await startDemo(), await startDemo()];
        const placesOf = async (cookie: string) =>
            placeListSchema.parse(
                await (await send('GET', '/places', { cookie })).json(),
            ).places;
        const mine = await placesOf(one.cookie);
        const theirs = await placesOf(two.cookie);
        expect(mine.map(({ title }) => title).sort()).toEqual(
            demoPlaces.map(({ title }) => title).sort(),
        );
        expect(mine.every(({ isSample }) => isSample)).toBe(true);
        expect(mine.filter(({ isFavorite }) => isFavorite)).toHaveLength(
            demoPlaces.filter(({ isFavorite }) => isFavorite).length,
        );
        const written = await db
            .select()
            .from(notes)
            .where(eq(notes.authorId, one.id));
        expect(written).toHaveLength(
            demoPlaces.flatMap((place) => place.notes).length,
        );

        // Neither can see or change the other's.
        const shown = new Set(mine.map(({ id }) => id));
        expect(theirs.some(({ id }) => shown.has(id))).toBe(false);
        const [target] = mine;
        await expectError(
            await send('DELETE', `/places/${target?.id}`, {
                cookie: two.cookie,
            }),
            404,
            'not_found',
        );
    });

    it('has the categories, friends, shares, request and notifications', async () => {
        const { cookie } = await startDemo();
        const read = async (path: string) =>
            (await send('GET', path, { cookie })).json();

        const { categories } = (await read('/categories')) as {
            categories: { name: string }[];
        };
        expect(categories.map(({ name }) => name)).toEqual([
            ...DEFAULT_CATEGORY_NAMES,
            DEMO_CATEGORY,
        ]);
        const { friends } = friendListSchema.parse(await read('/friends'));
        expect(friends.map(({ user }) => user.id).sort()).toEqual(
            [welcomeFriend, ...demoFriends].map(({ id }) => id).sort(),
        );
        const { incoming } = friendRequestsSchema.parse(
            await read('/friends/requests'),
        );
        expect(incoming.map(({ user }) => user.id)).toEqual([demoRequester.id]);

        const shares = [welcomeFriend, ...demoFriends].flatMap(
            (account) => account.places,
        ).length;
        const { places } = sharedPlaceListSchema.parse(await read('/shared'));
        expect(places).toHaveLength(shares);
        const { unreadCount } = notificationPageSchema.parse(
            await read('/notifications'),
        );
        expect(unreadCount).toBe(shares + 1);
        const activity = activityPageSchema.parse(await read('/activity'));
        expect(activity.items.length).toBeGreaterThan(0);
    });

    it('lets the visitor accept the request', async () => {
        const { cookie } = await startDemo();
        const res = await send(
            'POST',
            `/friends/requests/${demoRequester.id}/accept`,
            { cookie },
        );
        expect(res.status).toBe(204);
        // Another demo learns nothing of it.
        const other = await startDemo();
        const activity = activityPageSchema.parse(
            await (
                await send('GET', '/activity', { cookie: other.cookie })
            ).json(),
        );
        expect(
            activity.items.some(({ type }) => type === 'friend_accepted'),
        ).toBe(false);
    });
});

describe('the walls', () => {
    it('keep a demo and a real user from finding each other', async () => {
        const demo = await startDemo();
        const real = await signedIn();
        const [realUser] = await db
            .select()
            .from(users)
            .where(eq(users.id, real.userId));
        for (const [cookie, to] of [
            [demo.cookie, realUser?.username],
            [demo.cookie, realUser?.email],
            [real.cookie, demo.username],
            [real.cookie, demo.email],
        ]) {
            const res = await send('POST', '/friends/requests', {
                cookie,
                body: { to },
            });
            // The same answer as for a name nobody has.
            expect(res.status).toBe(201);
            expect(await res.json()).toEqual({ status: 'sent' });
        }
        for (const id of [demo.id, real.userId]) {
            const sent = await db
                .select()
                .from(friendRequests)
                .where(eq(friendRequests.senderId, id));
            expect(sent).toHaveLength(2);
            expect(sent.every((each) => each.recipientId === null)).toBe(true);
        }
    });

    it('refuse invite links, both ways', async () => {
        const demo = await startDemo();
        const real = await signedIn();
        await expectError(
            await send('POST', '/invites', { cookie: demo.cookie }),
            403,
            'demo_account',
        );
        const { token } = await (
            await send('POST', '/invites', { cookie: real.cookie })
        ).json<{ token: string }>();
        await expectError(
            await send('POST', '/invites/accept', {
                cookie: demo.cookie,
                body: { token },
            }),
            403,
            'demo_account',
        );
    });

    it('refuse sharing with someone real', async () => {
        const demo = await startDemo();
        const real = await signedIn();
        const { places } = placeListSchema.parse(
            await (
                await send('GET', '/places', { cookie: demo.cookie })
            ).json(),
        );
        const res = await send('PUT', `/places/${places[0]?.id}/shares`, {
            cookie: demo.cookie,
            body: { shares: [{ userId: real.userId, includeNotes: false }] },
        });
        await expectError(res, 409, 'not_friends');
    });

    it.each(CLOSED_TO_DEMOS)('close %s to a demo only', async (path) => {
        const body = {
            newEmail: 'someone@example.com',
            currentPassword: 'a long passphrase',
            newPassword: 'another long passphrase',
            provider: 'google',
            accountId: newId(),
        };
        const demo = await startDemo();
        const refused = await send('POST', `/auth${path}`, {
            cookie: demo.cookie,
            body,
        });
        expect(refused.status).toBe(403);
        expect(await refused.json()).toMatchObject({ code: 'DEMO_ACCOUNT' });
        // Still served, so a renamed endpoint can't reopen it unnoticed.
        const real = await signedIn();
        const answer = await send('POST', `/auth${path}`, {
            cookie: real.cookie,
            body,
        });
        expect(answer.status).not.toBe(404);
        expect(await answer.text()).not.toContain('DEMO_ACCOUNT');
    });

    it('leave demos out of the admin panel', async () => {
        const demo = await startDemo();
        const { items } = await listUsers(db, { q: demo.username, limit: 10 });
        expect(items).toEqual([]);
    });
});

describe('the rate limit', () => {
    it('allows each caller a few demos a minute', async () => {
        const left = 60_000 - (Date.now() % 60_000);
        if (left < 5_000) {
            await new Promise((resolve) => setTimeout(resolve, left + 50));
        }
        // Refused ones count too, and are quicker.
        verdict = () =>
            Response.json({
                success: false,
                'error-codes': ['timeout-or-duplicate'],
            });
        const statuses: number[] = [];
        for (let i = 0; i < 6; i++) {
            statuses.push((await ask(undefined, '198.18.23.1')).status);
        }
        expect(statuses).toEqual([403, 403, 403, 403, 403, 429]);
    });
});

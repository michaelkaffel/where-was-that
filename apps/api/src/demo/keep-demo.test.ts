import {
    DEFAULT_CATEGORY_NAMES,
    friendListSchema,
    newId,
    notificationPageSchema,
    placeListSchema,
    sharedPlaceListSchema,
} from '@wwt/shared';
import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { send } from '../../test/api-client';
import {
    authClient,
    db,
    LOCAL,
    PASSWORD,
    sessionCookie,
    userByEmail,
} from '../../test/auth-client';
import {
    GOOGLE_TOKEN_URL,
    googleTokens,
    type Profile,
} from '../../test/google';
import {
    accounts,
    activityEvents,
    categories,
    friendRequests,
    friendships,
    notes,
    placeFavorites,
    places,
    placeShares,
    sessions,
    users,
} from '../db/schema';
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

// Keeping a demo as a real account (DESIGN.md, Demo mode): by email or with
// Google, what stays and goes, and who can't.

const { call, freshEmail, emailsTo, linkTo, open, signUpVerified } = authClient(
    { ipPrefix: '198.18.31', emailPrefix: 'keep' },
);

const HOUR_MS = 60 * 60 * 1000;

let googleProfile: Profile;

beforeAll(async () => {
    const d1 = env.DB;
    await d1.batch(
        [welcomeFriend, ...demoAccounts]
            .flatMap((account) => seedStatements(db, account))
            .map(({ sql, params }) => d1.prepare(sql).bind(...params)),
    );
});

beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
        const url = input instanceof Request ? input.url : String(input);
        if (url === GOOGLE_TOKEN_URL) {
            return Promise.resolve(googleTokens(googleProfile));
        }
        if (url.endsWith('/turnstile/v0/siteverify')) {
            return Promise.resolve(
                Response.json({ success: true, 'error-codes': [] }),
            );
        }
        throw new Error(`Unexpected fetch: ${url}`);
    });
});

/** Every `name=value` a response sets, to send back as a browser would. */
const cookiesOf = (res: Response) =>
    res.headers
        .getSetCookie()
        .map((cookie) => cookie.split(';')[0] ?? '')
        .filter((pair) => !pair.endsWith('='))
        .join('; ');

const startDemo = async () => {
    const res = await call('/sign-in/demo', { body: { token: 'a-token' } });
    expect(res.status).toBe(200);
    const cookie = cookiesOf(res);
    const { user } = await (
        await call('/get-session', { cookie })
    ).json<{ user: { id: string; username: string } }>();
    return { cookie, ...user };
};

let names = 0;
const freshUsername = () => `keeper_${++names}`;

const askToKeep = (
    cookie: string | undefined,
    email: string,
    fields: Record<string, unknown> = {},
) =>
    call('/keep-demo', {
        cookie,
        body: {
            name: 'Robin Reyes',
            username: freshUsername(),
            email,
            password: PASSWORD,
            ...fields,
        },
    });

const userById = async (id: string) => {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
};

const expectStillDemo = async (id: string) =>
    expect(await userById(id)).toMatchObject({ isDemo: true, plan: 'paid' });

const errorOf = (res: Response) => {
    expect(res.status).toBe(302);
    const url = new URL(res.headers.get('location') ?? '');
    expect(url.pathname).toBe('/keep-demo');
    return url.searchParams.get('error');
};

const expectKept = (res: Response) => {
    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe(`${LOCAL}/?kept=demo`);
};

/** A place the visitor adds, with a photo, in the category named. */
const addPlace = async (
    ownerId: string,
    category: string,
    fields: Partial<typeof places.$inferInsert> = {},
) => {
    const owned = await db
        .select()
        .from(categories)
        .where(eq(categories.ownerId, ownerId));
    const id = newId();
    await db.insert(places).values({
        id,
        ownerId,
        categoryId: owned.find(({ name }) => name === category)?.id ?? '',
        title: 'My own find',
        lat: 44,
        lng: -121,
        visitedOn: '2026-07-04',
        capturedAt: '2026-07-04T12:00:00.000Z',
        ...fields,
    });
    return id;
};

describe('keeping a demo by email', () => {
    it('changes nothing until the link is opened, then converts it', async () => {
        const demo = await startDemo();
        const email = freshEmail();
        const username = freshUsername();
        const res = await askToKeep(demo.cookie, email, { username });
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ status: 'check_email' });
        await expectStillDemo(demo.id);
        expect(await userByEmail(email)).toBeUndefined();

        const opened = await open(linkTo(email), demo.cookie);
        expectKept(opened);
        expect(await userById(demo.id)).toMatchObject({
            email,
            username,
            displayName: 'Robin Reyes',
            emailVerified: true,
            isDemo: false,
            demoExpiresAt: null,
            plan: 'free',
            isAdmin: false,
        });

        // Signed in, for as long as anyone else, and the demo's session ended.
        const kept = await db
            .select()
            .from(sessions)
            .where(eq(sessions.userId, demo.id));
        expect(kept).toHaveLength(1);
        expect(Date.parse(kept[0]?.expiresAt ?? '')).toBeGreaterThan(
            Date.now() + 29 * 24 * HOUR_MS,
        );
        const setCookies = opened.headers.getSetCookie();
        expect(setCookies.find((c) => c.includes('.session_token='))).toMatch(
            /Max-Age=2592000/,
        );
        expect(setCookies.find((c) => c.includes('.dont_remember='))).toMatch(
            /Max-Age=0/,
        );
        expect(
            await (await call('/get-session', { cookie: demo.cookie })).json(),
        ).toBeNull();

        const signIn = await call('/sign-in/email', {
            body: { email, password: PASSWORD },
        });
        expect(signIn.status).toBe(200);
        // No longer walled off.
        const invite = await send('POST', '/invites', {
            cookie: sessionCookie(signIn),
        });
        expect(invite.status).toBe(201);
    });

    it('keeps what the visitor added, and only that', async () => {
        const demo = await startDemo();
        const { cookie } = demo;
        const mine = await addPlace(demo.id, 'Hikes');
        await db.insert(notes).values({
            id: newId(),
            placeId: mine,
            authorId: demo.id,
            body: 'Go early.',
            capturedAt: '2026-07-04T12:00:00.000Z',
        });
        const [friend] = demoFriends;
        const [friendsPlace] = friend?.places ?? [];
        if (friend === undefined || friendsPlace === undefined) {
            throw new Error('No demo friend with a place');
        }
        expect(
            (
                await send('PUT', `/places/${mine}/shares`, {
                    cookie,
                    body: {
                        shares: [{ userId: friend.id, includeNotes: true }],
                    },
                })
            ).ok,
        ).toBe(true);
        await db
            .insert(placeFavorites)
            .values({ userId: demo.id, placeId: friendsPlace.id });
        await send('POST', `/friends/requests/${demoRequester.id}/accept`, {
            cookie,
        });
        await send('POST', '/friends/requests', {
            cookie,
            body: { to: 'someone_real' },
        });

        const email = freshEmail();
        await askToKeep(cookie, email);
        const as = {
            cookie: sessionCookie(await open(linkTo(email))),
        };
        const read = async (path: string) =>
            (await send('GET', path, as)).json();

        const { places: left } = placeListSchema.parse(await read('/places'));
        expect(left.map(({ id }) => id)).toEqual([mine]);
        const written = await db
            .select()
            .from(notes)
            .where(eq(notes.authorId, demo.id));
        expect(written.map(({ body }) => body)).toEqual(['Go early.']);
        const { categories: listed } = (await read('/categories')) as {
            categories: { name: string }[];
        };
        expect(listed.map(({ name }) => name)).toEqual([
            ...DEFAULT_CATEGORY_NAMES,
        ]);

        // Only the welcome friend, as every account has.
        const { friends } = friendListSchema.parse(await read('/friends'));
        expect(friends.map(({ user }) => user.id)).toEqual([welcomeFriend.id]);
        const { places: shared } = sharedPlaceListSchema.parse(
            await read('/shared'),
        );
        expect(shared).toHaveLength(welcomeFriend.places.length);
        const { items } = notificationPageSchema.parse(
            await read('/notifications'),
        );
        expect(items).toHaveLength(welcomeFriend.places.length);

        const rowsLeft = await Promise.all([
            db.select().from(placeShares).where(eq(placeShares.placeId, mine)),
            db
                .select()
                .from(placeFavorites)
                .where(eq(placeFavorites.userId, demo.id)),
            db
                .select()
                .from(friendRequests)
                .where(eq(friendRequests.senderId, demo.id)),
            db
                .select()
                .from(friendships)
                .where(eq(friendships.userHighId, demoRequester.id)),
            db
                .select()
                .from(activityEvents)
                .where(eq(activityEvents.friendId, demo.id)),
        ]);
        expect(rowsLeft.flat()).toEqual([]);
    });

    it('keeps the sample category if the visitor used it, and leaves other demos alone', async () => {
        const [demo, other] = [await startDemo(), await startDemo()];
        await addPlace(demo.id, DEMO_CATEGORY);
        const email = freshEmail();
        await askToKeep(demo.cookie, email);
        expectKept(await open(linkTo(email)));
        const owned = await db
            .select()
            .from(categories)
            .where(eq(categories.ownerId, demo.id));
        expect(owned.map(({ name }) => name)).toContain(DEMO_CATEGORY);

        await expectStillDemo(other.id);
        const theirs = await db
            .select()
            .from(places)
            .where(eq(places.ownerId, other.id));
        expect(theirs).toHaveLength(demoPlaces.length);
    });

    it('deletes photos put on sample places, and no others', async () => {
        const demo = await startDemo();
        const [sampleKey, ownKey] = [newId(), newId()].map(
            (id) => `photos/${demo.id}/${id}`,
        );
        for (const key of [sampleKey, ownKey]) {
            for (const size of ['display', 'thumbnail']) {
                await env.PHOTOS.put(`${key}/${size}`, 'a photo');
            }
        }
        await addPlace(demo.id, 'Hikes', {
            isSample: true,
            imageKey: sampleKey,
        });
        await addPlace(demo.id, 'Hikes', { imageKey: ownKey });
        const email = freshEmail();
        await askToKeep(demo.cookie, email);
        expectKept(await open(linkTo(email)));
        await vi.waitFor(async () => {
            const { objects } = await env.PHOTOS.list({
                prefix: `photos/${demo.id}/`,
            });
            expect(objects.map(({ key }) => key)).toEqual([
                `${ownKey}/display`,
                `${ownKey}/thumbnail`,
            ]);
        });
    });

    it('answers the same for an email with an account, and tells its owner', async () => {
        const owner = freshEmail();
        await signUpVerified({ email: owner });
        const demo = await startDemo();
        const res = await askToKeep(demo.cookie, owner);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ status: 'check_email' });
        const latest = emailsTo(owner).at(-1);
        expect(latest?.subject).toBe(
            'You already have a Where Was That account',
        );
        expect(latest?.text).not.toContain('/keep-demo');
        await expectStillDemo(demo.id);
    });

    it('works once, and only from the latest email', async () => {
        const demo = await startDemo();
        const [wrong, right] = [freshEmail(), freshEmail()];
        await askToKeep(demo.cookie, wrong);
        await askToKeep(demo.cookie, right);
        expect(errorOf(await open(linkTo(wrong)))).toBe('DEMO_LINK');
        await expectStillDemo(demo.id);
        // The wrong token didn't use up the right one.
        expectKept(await open(linkTo(right)));
        expect(errorOf(await open(linkTo(right)))).toBe('DEMO_LINK');
    });

    it('can’t be pointed at another demo', async () => {
        const [mine, theirs] = [await startDemo(), await startDemo()];
        const [email, other] = [freshEmail(), freshEmail()];
        await askToKeep(mine.cookie, email);
        await askToKeep(theirs.cookie, other);
        const link = linkTo(email);
        link.searchParams.set('demo', theirs.id);
        expect(errorOf(await open(link))).toBe('DEMO_LINK');
        await expectStillDemo(theirs.id);
    });

    it('is refused if someone signs up with the email first', async () => {
        const demo = await startDemo();
        const email = freshEmail();
        await askToKeep(demo.cookie, email);
        const link = linkTo(email);
        await signUpVerified({ email });
        expect(errorOf(await open(link))).toBe('DEMO_EMAIL_TAKEN');
        await expectStillDemo(demo.id);
    });

    it('gives another username if the chosen one is gone by then', async () => {
        const demo = await startDemo();
        const email = freshEmail();
        const username = freshUsername();
        await askToKeep(demo.cookie, email, { username });
        const link = linkTo(email);
        await signUpVerified({ email: freshEmail(), username });
        expectKept(await open(link));
        const user = await userById(demo.id);
        expect(user?.username).toBe(email.split('@')[0]);
    });

    it('checks the fields, and says when a username is taken', async () => {
        const demo = await startDemo();
        const taken = freshUsername();
        await signUpVerified({ email: freshEmail(), username: taken });
        const res = await askToKeep(demo.cookie, freshEmail(), {
            username: taken,
        });
        expect(res.status).toBe(400);
        expect(await res.json()).toMatchObject({
            code: 'USERNAME_IS_ALREADY_TAKEN',
        });
        for (const fields of [
            { password: 'short' },
            { email: 'nope' },
            { name: ' ' },
        ]) {
            const refused = await askToKeep(demo.cookie, freshEmail(), fields);
            expect(refused.status).toBe(400);
        }
        // Fields the app sets are ignored.
        const email = freshEmail();
        await askToKeep(demo.cookie, email, { plan: 'paid', isAdmin: true });
        expectKept(await open(linkTo(email)));
        expect(await userById(demo.id)).toMatchObject({
            plan: 'free',
            isAdmin: false,
        });
    });

    it('is only for a demo that’s running', async () => {
        const real = sessionCookie(
            await signUpVerified({ email: freshEmail() }),
        );
        const ended = await startDemo();
        await db
            .update(users)
            .set({ demoExpiresAt: new Date(Date.now() - 1000).toISOString() })
            .where(eq(users.id, ended.id));
        for (const cookie of [undefined, real, ended.cookie]) {
            const res = await askToKeep(cookie, freshEmail());
            expect(res.status).toBe(403);
            expect(await res.json()).toMatchObject({ code: 'DEMO_ENDED' });
        }
    });

    it('makes the demo wait for the link, but not for ever', async () => {
        const demo = await startDemo();
        const endsIn = async () =>
            Date.parse((await userById(demo.id))?.demoExpiresAt ?? '') -
            Date.now();
        // Nearly over: it gets the link's 24 hours.
        const startedHoursAgo = (hours: number) =>
            db
                .update(users)
                .set({
                    createdAt: new Date(
                        Date.now() - hours * HOUR_MS,
                    ).toISOString(),
                    demoExpiresAt: new Date(Date.now() + HOUR_MS).toISOString(),
                })
                .where(eq(users.id, demo.id));
        await startedHoursAgo(23);
        await askToKeep(demo.cookie, freshEmail());
        expect(await endsIn()).toBeGreaterThan(23.9 * HOUR_MS);
        // Asked again a day later: 48 hours from the start at most.
        await startedHoursAgo(46);
        await askToKeep(demo.cookie, freshEmail());
        expect(await endsIn()).toBeLessThan(2.1 * HOUR_MS);
    });
});

describe('keeping a demo with Google', () => {
    let subs = 0;
    const freshProfile = (fields: Partial<Profile> = {}): Profile => ({
        sub: `keep-google-${++subs}`,
        email: freshEmail(),
        email_verified: true,
        name: 'Pat Hiker',
        ...fields,
    });

    const start = (cookie: string | undefined, keepDemo = true) =>
        call('/sign-in/social', {
            cookie,
            body: {
                provider: 'google',
                callbackURL: '/?kept=demo',
                newUserCallbackURL: '/?kept=demo',
                errorCallbackURL: '/keep-demo',
                ...(keepDemo ? { additionalData: { keepDemo: true } } : {}),
            },
        });

    /** The whole trip to Google and back, as `profile`. */
    const continueWithGoogle = async (
        cookie: string,
        profile: Profile,
        keepDemo = true,
    ) => {
        googleProfile = profile;
        const res = await start(cookie, keepDemo);
        expect(res.status).toBe(200);
        const { url } = await res.json<{ url: string }>();
        const state = new URL(url).searchParams.get('state') ?? '';
        return app.request(
            `${LOCAL}/api/auth/callback/google?code=a-code&state=${state}`,
            { headers: { cookie: `${cookie}; ${cookiesOf(res)}` } },
            env,
        );
    };

    const errorAt = (res: Response) => {
        expect(res.status).toBe(302);
        const url = new URL(res.headers.get('location') ?? '', LOCAL);
        expect(url.pathname).toBe('/keep-demo');
        return url.searchParams.get('error');
    };

    it('converts the demo and signs in to it', async () => {
        const demo = await startDemo();
        const mine = await addPlace(demo.id, 'Hikes');
        const profile = freshProfile();
        const res = await continueWithGoogle(demo.cookie, profile);
        expect(res.status).toBe(302);
        expect(res.headers.get('location')).toContain('/?kept=demo');
        expect(await userById(demo.id)).toMatchObject({
            email: profile.email,
            username: profile.email.split('@')[0],
            displayName: 'Pat Hiker',
            emailVerified: true,
            isDemo: false,
            plan: 'free',
        });
        const linked = await db
            .select()
            .from(accounts)
            .where(eq(accounts.userId, demo.id));
        expect(linked.map(({ providerId }) => providerId)).toEqual(['google']);
        const { places: left } = placeListSchema.parse(
            await (
                await send('GET', '/places', { cookie: sessionCookie(res) })
            ).json(),
        );
        expect(left.map(({ id }) => id)).toEqual([mine]);
    });

    it('keeps a name and username chosen in settings', async () => {
        const demo = await startDemo();
        const username = freshUsername();
        const saved = await call('/update-user', {
            cookie: demo.cookie,
            body: { name: 'Trail Name', username },
        });
        expect(saved.status).toBe(200);
        await continueWithGoogle(demo.cookie, freshProfile());
        expect(await userById(demo.id)).toMatchObject({
            displayName: 'Trail Name',
            username,
        });
    });

    it('refuses a Google account that already has an account here', async () => {
        const email = freshEmail();
        await signUpVerified({ email });
        const linkedElsewhere = freshProfile();
        const first = await startDemo();
        await continueWithGoogle(first.cookie, linkedElsewhere);

        for (const profile of [
            freshProfile({ email }),
            // The same Google account, after changing its email.
            { ...linkedElsewhere, email: freshEmail() },
        ]) {
            const demo = await startDemo();
            const res = await continueWithGoogle(demo.cookie, profile);
            expect(errorAt(res)).toBe('DEMO_GOOGLE_TAKEN');
            await expectStillDemo(demo.id);
            // Still signed in to the demo, not to the other account.
            const session = await (
                await call('/get-session', { cookie: demo.cookie })
            ).json<{ user: { id: string } }>();
            expect(session.user.id).toBe(demo.id);
        }
    });

    it('refuses an email Google hasn’t verified', async () => {
        const demo = await startDemo();
        const res = await continueWithGoogle(
            demo.cookie,
            freshProfile({ email_verified: false }),
        );
        expect(errorAt(res)).toBe('email_not_verified');
        await expectStillDemo(demo.id);
    });

    it('makes no empty account for a demo that ended on the way', async () => {
        const demo = await startDemo();
        googleProfile = freshProfile();
        const res = await start(demo.cookie);
        const { url } = await res.json<{ url: string }>();
        await db.delete(users).where(eq(users.id, demo.id));
        const back = await app.request(
            `${LOCAL}/api/auth/callback/google?code=a-code&state=${new URL(url).searchParams.get('state')}`,
            { headers: { cookie: cookiesOf(res) } },
            env,
        );
        expect(errorAt(back)).toBe('DEMO_ENDED');
        expect(await userByEmail(googleProfile.email)).toBeUndefined();
    });

    it('is only for a demo, and only when asked', async () => {
        const real = sessionCookie(
            await signUpVerified({ email: freshEmail() }),
        );
        for (const cookie of [undefined, real]) {
            const res = await start(cookie);
            expect(res.status).toBe(403);
            expect(await res.json()).toMatchObject({ code: 'DEMO_ENDED' });
        }
        // An ordinary Google sign-in leaves the demo as it is.
        const demo = await startDemo();
        const profile = freshProfile();
        await continueWithGoogle(demo.cookie, profile, false);
        await expectStillDemo(demo.id);
        expect((await userByEmail(profile.email))?.id).not.toBe(demo.id);
    });
});

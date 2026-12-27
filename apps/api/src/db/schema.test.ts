import { newId, placeSchema, timestampSchema } from '@wwt/shared';
import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { createDb, type Db } from './index';
import {
    activityEvents,
    categories,
    friendRequests,
    friendships,
    invites,
    notes,
    notifications,
    placeFavorites,
    places,
    placeShares,
    users,
} from './schema';

// These tests run the real migrations on a local D1 and check the rules the
// database enforces on its own: CHECKs, unique indexes and foreign keys.

let db: Db;

beforeEach(() => {
    db = createDb(env.DB);
});

/** The database's error text, whether or not Drizzle wrapped it. */
const failure = async (query: PromiseLike<unknown>): Promise<string> => {
    try {
        await query;
    } catch (error) {
        const messages: string[] = [];
        for (let e: unknown = error; e instanceof Error; e = e.cause) {
            messages.push(e.message);
        }
        return messages.join(' | ');
    }
    throw new Error('Expected the query to fail');
};

const addUser = async (overrides: Partial<typeof users.$inferInsert> = {}) => {
    const id = newId();
    const [user] = await db
        .insert(users)
        .values({
            id,
            displayName: 'Sam',
            email: `${id}@example.com`,
            username: `u${id.replaceAll('-', '').slice(-20)}`,
            ...overrides,
        })
        .returning();
    return user!;
};

const addCategory = async (ownerId: string, name = 'Campsites') => {
    const [category] = await db
        .insert(categories)
        .values({ id: newId(), ownerId, name })
        .returning();
    return category!;
};

const addPlace = async (
    ownerId: string,
    categoryId: string,
    overrides: Partial<typeof places.$inferInsert> = {},
) => {
    const [place] = await db
        .insert(places)
        .values({
            id: newId(),
            ownerId,
            categoryId,
            title: 'Blue Lake',
            lat: 44.42,
            lng: -121.86,
            visitedOn: '2026-07-04',
            capturedAt: '2026-07-04T18:30:00.000Z',
            ...overrides,
        })
        .returning();
    return place!;
};

/** Two users as a friendships row orders them. */
const addPair = async () => {
    const [low, high] = [await addUser(), await addUser()].sort((a, b) =>
        a.id < b.id ? -1 : 1,
    );
    return { low: low!, high: high! };
};

describe('storage formats', () => {
    it('fills created_at as an ISO 8601 moment in UTC with milliseconds', async () => {
        const user = await addUser();
        expect(timestampSchema.safeParse(user.createdAt).success).toBe(true);
        expect(user.createdAt).toMatch(
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/,
        );
        expect(new Date(user.createdAt).toISOString()).toBe(user.createdAt);
    });

    it('reads a place back in the shape of the shared contract', async () => {
        const user = await addUser();
        const category = await addCategory(user.id);
        const place = await addPlace(user.id, category.id);
        const parsed = placeSchema.safeParse({ ...place, isFavorite: false });
        expect(parsed.error).toBeUndefined();
        expect(place.isSample).toBe(false);
        expect(place.description).toBe('');
    });
});

describe('users', () => {
    it('keeps usernames and emails lowercase', async () => {
        expect(await failure(addUser({ username: 'Sam_Smith' }))).toMatch(
            /CHECK constraint failed: users_username_lowercase/,
        );
        expect(await failure(addUser({ email: 'Sam@Example.com' }))).toMatch(
            /CHECK constraint failed: users_email_lowercase/,
        );
    });

    it('rejects a taken username or email', async () => {
        const sam = await addUser();
        expect(await failure(addUser({ username: sam.username }))).toMatch(
            /UNIQUE constraint failed: users\.username/,
        );
        expect(await failure(addUser({ email: sam.email }))).toMatch(
            /UNIQUE constraint failed: users\.email/,
        );
    });

    it('accepts only the shared plans', async () => {
        expect(
            await failure(addUser({ plan: 'gold' as unknown as 'free' })),
        ).toMatch(/CHECK constraint failed: users_plan/);
    });

    it('gives demo accounts, and only them, an expiry', async () => {
        expect(await failure(addUser({ isDemo: true }))).toMatch(
            /CHECK constraint failed: users_demo_expiry/,
        );
        expect(
            await failure(
                addUser({ demoExpiresAt: '2026-12-20T00:00:00.000Z' }),
            ),
        ).toMatch(/CHECK constraint failed: users_demo_expiry/);
        const demo = await addUser({
            isDemo: true,
            demoExpiresAt: '2026-12-20T00:00:00.000Z',
        });
        expect(demo.isDemo).toBe(true);
    });
});

describe('categories', () => {
    it('are unique per owner regardless of case', async () => {
        const sam = await addUser();
        await addCategory(sam.id, 'Hot springs');
        expect(await failure(addCategory(sam.id, 'HOT SPRINGS'))).toMatch(
            /UNIQUE constraint failed/,
        );
        const alex = await addUser();
        expect((await addCategory(alex.id, 'Hot springs')).name).toBe(
            'Hot springs',
        );
    });

    it("can't be deleted while they have places", async () => {
        const sam = await addUser();
        const category = await addCategory(sam.id);
        await addPlace(sam.id, category.id);
        expect(
            await failure(
                db.delete(categories).where(eq(categories.id, category.id)),
            ),
        ).toMatch(/FOREIGN KEY constraint failed/);
    });
});

describe('places', () => {
    it('keep pins on the globe', async () => {
        const sam = await addUser();
        const category = await addCategory(sam.id);
        expect(
            await failure(addPlace(sam.id, category.id, { lat: 90.5 })),
        ).toMatch(/CHECK constraint failed: places_lat/);
        expect(
            await failure(addPlace(sam.id, category.id, { lng: -180.5 })),
        ).toMatch(/CHECK constraint failed: places_lng/);
    });

    it('keep a saved copy when the original is deleted', async () => {
        const sam = await addUser();
        const alex = await addUser();
        const original = await addPlace(sam.id, (await addCategory(sam.id)).id);
        const copy = await addPlace(alex.id, (await addCategory(alex.id)).id, {
            copiedFromPlaceId: original.id,
        });
        await db.delete(places).where(eq(places.id, original.id));
        const [kept] = await db
            .select()
            .from(places)
            .where(eq(places.id, copy.id));
        expect(kept?.copiedFromPlaceId).toBeNull();
    });
});

describe('friendships', () => {
    it('store each pair once, lower id first', async () => {
        const { low, high } = await addPair();
        expect(
            await failure(
                db.insert(friendships).values({
                    userLowId: high.id,
                    userHighId: low.id,
                    requestedBy: high.id,
                    status: 'blocked',
                }),
            ),
        ).toMatch(/CHECK constraint failed: friendships_order/);
    });

    it('are requested by one of the pair', async () => {
        const { low, high } = await addPair();
        const outsider = await addUser();
        expect(
            await failure(
                db.insert(friendships).values({
                    userLowId: low.id,
                    userHighId: high.id,
                    requestedBy: outsider.id,
                    status: 'blocked',
                }),
            ),
        ).toMatch(/CHECK constraint failed: friendships_requested_by/);
    });

    it('have an accepted time exactly when accepted', async () => {
        const { low, high } = await addPair();
        const pair = {
            userLowId: low.id,
            userHighId: high.id,
            requestedBy: low.id,
        };
        expect(
            await failure(
                db.insert(friendships).values({ ...pair, status: 'accepted' }),
            ),
        ).toMatch(/CHECK constraint failed: friendships_accepted_at/);
        expect(
            await failure(
                db.insert(friendships).values({
                    ...pair,
                    status: 'blocked',
                    acceptedAt: '2026-12-19T00:00:00.000Z',
                }),
            ),
        ).toMatch(/CHECK constraint failed: friendships_accepted_at/);
    });

    it('accept only the shared statuses', async () => {
        const { low, high } = await addPair();
        expect(
            await failure(
                db.insert(friendships).values({
                    userLowId: low.id,
                    userHighId: high.id,
                    requestedBy: low.id,
                    status: 'maybe' as unknown as 'blocked',
                }),
            ),
        ).toMatch(/CHECK constraint failed: friendships_status/);
    });
});

describe('friend requests', () => {
    it('outlive the account they were for, so nothing shows it went', async () => {
        const sam = await addUser();
        const alex = await addUser();
        await db.insert(friendRequests).values({
            id: newId(),
            senderId: sam.id,
            sentTo: 'alex',
            recipientId: alex.id,
        });
        const sent = () =>
            db
                .select({ recipientId: friendRequests.recipientId })
                .from(friendRequests)
                .where(eq(friendRequests.senderId, sam.id));
        await db.delete(users).where(eq(users.id, alex.id));
        expect(await sent()).toEqual([{ recipientId: null }]);
        await db.delete(users).where(eq(users.id, sam.id));
        expect(await sent()).toEqual([]);
    });

    it('can’t be to oneself', async () => {
        const sam = await addUser();
        expect(
            await failure(
                db.insert(friendRequests).values({
                    id: newId(),
                    senderId: sam.id,
                    sentTo: 'sam',
                    recipientId: sam.id,
                }),
            ),
        ).toMatch(/CHECK constraint failed: friend_requests_not_to_self/);
    });
});

describe('activity and notifications', () => {
    it('tie place events to a place and friend events to a friend', async () => {
        const sam = await addUser();
        const alex = await addUser();
        const place = await addPlace(sam.id, (await addCategory(sam.id)).id);
        const event = { id: newId(), actorId: sam.id };
        expect(
            await failure(
                db
                    .insert(activityEvents)
                    .values({ ...event, type: 'place_added' }),
            ),
        ).toMatch(/CHECK constraint failed: activity_events_subject/);
        expect(
            await failure(
                db.insert(activityEvents).values({
                    ...event,
                    type: 'friend_accepted',
                    friendId: alex.id,
                    placeId: place.id,
                }),
            ),
        ).toMatch(/CHECK constraint failed: activity_events_subject/);
        await db
            .insert(activityEvents)
            .values({ ...event, type: 'place_added', placeId: place.id });
    });

    it('carry a place only on place_shared notifications', async () => {
        const sam = await addUser();
        const alex = await addUser();
        const place = await addPlace(sam.id, (await addCategory(sam.id)).id);
        const base = { id: newId(), userId: alex.id, actorId: sam.id };
        expect(
            await failure(
                db
                    .insert(notifications)
                    .values({ ...base, type: 'place_shared' }),
            ),
        ).toMatch(/CHECK constraint failed: notifications_place_shared/);
        expect(
            await failure(
                db.insert(notifications).values({
                    ...base,
                    type: 'friend_request',
                    placeId: place.id,
                }),
            ),
        ).toMatch(/CHECK constraint failed: notifications_place_shared/);
    });
});

describe('invites', () => {
    it('record when they were used', async () => {
        const sam = await addUser();
        const alex = await addUser();
        expect(
            await failure(
                db.insert(invites).values({
                    tokenHash: newId(),
                    inviterId: sam.id,
                    expiresAt: '2026-12-26T00:00:00.000Z',
                    usedBy: alex.id,
                }),
            ),
        ).toMatch(/CHECK constraint failed: invites_used/);
    });
});

describe('deleting a user', () => {
    it('removes everything they own and their side of every relationship', async () => {
        const { low: sam, high: alex } = await addPair();
        const category = await addCategory(sam.id);
        const place = await addPlace(sam.id, category.id);
        await db.insert(notes).values({
            id: newId(),
            placeId: place.id,
            authorId: sam.id,
            body: 'Quiet on weekdays',
            capturedAt: '2026-07-04T19:00:00.000Z',
        });
        await db
            .insert(placeFavorites)
            .values({ userId: alex.id, placeId: place.id });
        await db
            .insert(placeShares)
            .values({ placeId: place.id, sharedWithUserId: alex.id });
        await db.insert(friendships).values({
            userLowId: sam.id,
            userHighId: alex.id,
            requestedBy: sam.id,
            status: 'accepted',
            acceptedAt: '2026-12-19T00:00:00.000Z',
        });
        await db.insert(notifications).values({
            id: newId(),
            userId: alex.id,
            actorId: sam.id,
            type: 'place_shared',
            placeId: place.id,
        });

        await db.delete(users).where(eq(users.id, sam.id));

        expect(
            await db
                .select()
                .from(categories)
                .where(eq(categories.ownerId, sam.id)),
        ).toEqual([]);
        expect(
            await db.select().from(places).where(eq(places.id, place.id)),
        ).toEqual([]);
        expect(
            await db.select().from(notes).where(eq(notes.placeId, place.id)),
        ).toEqual([]);
        expect(
            await db
                .select()
                .from(placeFavorites)
                .where(eq(placeFavorites.userId, alex.id)),
        ).toEqual([]);
        expect(
            await db
                .select()
                .from(placeShares)
                .where(eq(placeShares.sharedWithUserId, alex.id)),
        ).toEqual([]);
        expect(
            await db
                .select()
                .from(friendships)
                .where(eq(friendships.userHighId, alex.id)),
        ).toEqual([]);
        expect(
            await db
                .select()
                .from(notifications)
                .where(eq(notifications.userId, alex.id)),
        ).toEqual([]);
        expect(
            await db.select().from(users).where(eq(users.id, alex.id)),
        ).toHaveLength(1);
    });
});

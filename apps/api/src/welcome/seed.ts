import { newId } from '@wwt/shared';
import {
    and,
    eq,
    notExists,
    notInArray,
    or,
    type Query,
    type SQL,
    sql,
} from 'drizzle-orm';
import type { Db } from '../db';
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
import { WELCOME_FRIEND_ID } from '../db/welcome';
import { type WelcomeContent, welcomeContentSchema } from './content';

// Makes the welcome friend's account and places match ./content.ts. Run by
// apps/web/scripts/seed-welcome.ts, never by the Worker, once per deploy: it
// can run any number of times.

/** Undeliverable by design (RFC 2606), so nobody can take the account over by email. */
const EMAIL = 'welcome@where-was-that.invalid';

/** A statement as D1's HTTP API takes it: every value is text there. */
export type SeedStatement = { sql: string; params: string[] };

const asText = (value: unknown): string => {
    if (typeof value === 'string') return value;
    if (typeof value === 'number') return String(value);
    throw new Error(`Can't send ${typeof value} to D1`);
};

/** Noon in UTC, which is the same day all over the Americas. */
const noon = (day: string) => `${day}T12:00:00.000Z`;

const idList = (ids: string[]): SQL =>
    sql`(select value from json_each(${JSON.stringify(ids)}))`;

/** A UUIDv7 for each row an insert reads: this moment, then random. */
const freshId = (): SQL<string> => {
    const start = newId().slice(0, 15);
    return sql<string>`${start} || lower(substr(hex(randomblob(2)), 1, 3) || '-a' || substr(hex(randomblob(2)), 1, 3) || '-' || hex(randomblob(6)))`;
};

/** The statements, in order, to run as one batch. */
export const seedStatements = (
    db: Db,
    content: WelcomeContent,
): SeedStatement[] => {
    const {
        displayName,
        username,
        avatarKey,
        places: wanted,
    } = welcomeContentSchema.parse(content);
    const now = new Date().toISOString();
    const isWelcome = eq(places.ownerId, WELCOME_FRIEND_ID);
    const profile = {
        displayName,
        username,
        // Written as SQL, since a null can't be sent as text.
        avatarKey: avatarKey ?? sql`null`,
    };
    const categoryNames = [...new Set(wanted.map(({ category }) => category))];

    // A place is new to the friends until its event is written, below. After
    // that, someone who took it off their list doesn't get it back.
    const isNew = notExists(
        db
            .select({ one: sql`1` })
            .from(activityEvents)
            .where(
                and(
                    eq(activityEvents.placeId, places.id),
                    eq(activityEvents.type, 'place_shared'),
                ),
            ),
    );
    const friendId = sql<string>`case when ${friendships.userLowId} = ${WELCOME_FRIEND_ID} then ${friendships.userHighId} else ${friendships.userLowId} end`;
    const isFriendship = and(
        eq(friendships.status, 'accepted'),
        or(
            eq(friendships.userLowId, WELCOME_FRIEND_ID),
            eq(friendships.userHighId, WELCOME_FRIEND_ID),
        ),
    );

    const queries: { toSQL: () => Query }[] = [
        db
            .insert(users)
            .values({
                id: WELCOME_FRIEND_ID,
                email: EMAIL,
                isSystem: true,
                ...profile,
            })
            .onConflictDoUpdate({ target: users.id, set: profile }),
        ...categoryNames.map((name, sortOrder) =>
            db
                .insert(categories)
                .values({
                    id: newId(),
                    ownerId: WELCOME_FRIEND_ID,
                    name,
                    sortOrder,
                })
                .onConflictDoNothing(),
        ),
        // Their notes, shares, notifications and events go too.
        db
            .delete(places)
            .where(
                and(
                    isWelcome,
                    notInArray(places.id, idList(wanted.map(({ id }) => id))),
                ),
            ),
        ...wanted.map(
            ({ id, category, title, description, lat, lng, ...place }) => {
                const fields = {
                    categoryId: sql`(select ${categories.id} from ${categories} where ${categories.ownerId} = ${WELCOME_FRIEND_ID} and lower(${categories.name}) = lower(${category}))`,
                    title,
                    description,
                    lat,
                    lng,
                    visitedOn: place.visitedOn,
                    imageKey: place.imageKey,
                    capturedAt: noon(place.visitedOn),
                };
                return db
                    .insert(places)
                    .values({ id, ownerId: WELCOME_FRIEND_ID, ...fields })
                    .onConflictDoUpdate({
                        target: places.id,
                        set: fields,
                        setWhere: isWelcome,
                    });
            },
        ),
        db
            .delete(notes)
            .where(
                and(
                    eq(notes.authorId, WELCOME_FRIEND_ID),
                    notInArray(
                        notes.id,
                        idList(
                            wanted.flatMap((place) =>
                                place.notes.map(({ id }) => id),
                            ),
                        ),
                    ),
                ),
            ),
        ...wanted.flatMap((place) =>
            place.notes.map(({ id, body, writtenOn }) => {
                const fields = {
                    placeId: place.id,
                    body,
                    capturedAt: noon(writtenOn),
                };
                return db
                    .insert(notes)
                    .values({ id, authorId: WELCOME_FRIEND_ID, ...fields })
                    .onConflictDoUpdate({
                        target: notes.id,
                        set: fields,
                        setWhere: eq(notes.authorId, WELCOME_FRIEND_ID),
                    });
            }),
        ),
        db.insert(placeShares).select(
            db
                .select({
                    placeId: places.id,
                    sharedWithUserId: friendId.as('shared_with_user_id'),
                    includeNotes: sql<boolean>`1`.as('include_notes'),
                    sharedAt: sql<string>`${now}`.as('shared_at'),
                })
                .from(places)
                .innerJoin(friendships, isFriendship)
                .where(and(isWelcome, isNew)),
        ),
        db.insert(notifications).select(
            db
                .select({
                    id: freshId().as('id'),
                    userId: placeShares.sharedWithUserId,
                    type: sql<'place_shared'>`'place_shared'`.as('type'),
                    actorId: places.ownerId,
                    placeId: places.id,
                    readAt: sql<null>`null`.as('read_at'),
                    createdAt: sql<string>`${now}`.as('created_at'),
                })
                .from(places)
                .innerJoin(placeShares, eq(placeShares.placeId, places.id))
                .where(and(isWelcome, isNew)),
        ),
        // One each, in order, so their ids keep the order of the content.
        ...wanted.map(({ id }) =>
            db.insert(activityEvents).select(
                db
                    .select({
                        id: sql<string>`${newId()}`.as('id'),
                        actorId: places.ownerId,
                        type: sql<'place_shared'>`'place_shared'`.as('type'),
                        placeId: places.id,
                        friendId: sql<null>`null`.as('friend_id'),
                        createdAt: sql<string>`${now}`.as('created_at'),
                    })
                    .from(places)
                    .where(and(eq(places.id, id), isWelcome, isNew)),
            ),
        ),
    ];
    return queries.map((query) => {
        const { sql: text, params } = query.toSQL();
        return { sql: text, params: params.map(asText) };
    });
};

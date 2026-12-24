import {
    categoryListSchema,
    type CreatePlaceInput,
    newId,
    type Note,
    noteListSchema,
    noteSchema,
    type Place,
    placeListSchema,
    placeSchema,
    PLAN_LIMITS,
} from '@wwt/shared';
import { eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
    expectError,
    send,
    type SignedInUser,
    userFactory,
} from '../../test/api-client';
import { db } from '../../test/auth-client';
import { activityEvents, notes, places, users } from '../db/schema';

// Places and their notes (DESIGN.md, Places and notes), against a local D1.

type Member = SignedInUser & { categoryIds: string[] };

const signedIn = userFactory({
    ipPrefix: '203.0.113',
    emailPrefix: 'explorer',
});

const newMember = async (): Promise<Member> => {
    const user = await signedIn();
    const res = await send('GET', '/categories', user);
    const { categories } = categoryListSchema.parse(await res.json());
    return { ...user, categoryIds: categories.map(({ id }) => id) };
};

// Password hashing makes each sign-up take about a second, so tests that
// only touch rows they made themselves share two users.
const shared = new Map<string, Promise<Member>>();
const member = (name: 'owner' | 'other'): Promise<Member> => {
    const made = shared.get(name) ?? newMember();
    shared.set(name, made);
    return made;
};

const input = (
    user: Member,
    fields: Partial<CreatePlaceInput> = {},
): CreatePlaceInput => ({
    id: newId(),
    categoryId: user.categoryIds[0] ?? '',
    title: 'Blue Lake',
    lat: 44.42,
    lng: -121.86,
    visitedOn: '2026-07-04',
    capturedAt: '2026-07-04T18:30:00.000Z',
    ...fields,
});

const post = (user: Member, body: unknown) =>
    send('POST', '/places', { cookie: user.cookie, body });

const added = async (
    user: Member,
    fields: Partial<CreatePlaceInput> = {},
): Promise<Place> => {
    const res = await post(user, input(user, fields));
    expect(res.status).toBe(201);
    return placeSchema.parse(await res.json());
};

const read = async (user: Member, id: string): Promise<Place> => {
    const res = await send('GET', `/places/${id}`, user);
    expect(res.status).toBe(200);
    return placeSchema.parse(await res.json());
};

const list = async (user: Member): Promise<Place[]> => {
    const res = await send('GET', '/places', user);
    expect(res.status).toBe(200);
    return placeListSchema.parse(await res.json()).places;
};

const patch = (user: Member, id: string, body: unknown) =>
    send('PATCH', `/places/${id}`, { cookie: user.cookie, body });

const rowCount = async (id: string) =>
    (await db.select().from(places).where(eq(places.id, id))).length;

/** Fills the user's places up to `total`, straight into the database. */
const fillTo = async (user: Member, total: number) => {
    const [first, ...rest] = Array.from({ length: total }, () =>
        db.insert(places).values({ ...input(user), ownerId: user.userId }),
    );
    if (first !== undefined) await db.batch([first, ...rest]);
};

describe('adding a place', () => {
    it('saves it with defaults for what was left out', async () => {
        const user = await member('owner');
        const body = input(user, { title: '  Blue Lake ' });
        const res = await post(user, body);
        expect(res.status).toBe(201);
        const place = placeSchema.parse(await res.json());
        expect(place).toMatchObject({
            ...body,
            title: 'Blue Lake',
            ownerId: user.userId,
            description: '',
            addressText: null,
            imageKey: null,
            isFavorite: false,
            isSample: false,
            copiedFromPlaceId: null,
        });
        expect(await read(user, place.id)).toEqual(place);
    });

    it('records an activity event', async () => {
        const user = await member('owner');
        const { id } = await added(user);
        const events = await db
            .select()
            .from(activityEvents)
            .where(eq(activityEvents.placeId, id));
        expect(events).toMatchObject([
            { type: 'place_added', actorId: user.userId },
        ]);
    });

    it('takes only the listed fields from the request', async () => {
        const user = await member('owner');
        const other = await member('other');
        const res = await post(user, {
            ...input(user),
            ownerId: other.userId,
            isSample: true,
            imageKey: 'photos/someone/else',
            createdAt: '2020-01-01T00:00:00.000Z',
        });
        const place = placeSchema.parse(await res.json());
        expect(place.ownerId).toBe(user.userId);
        expect(place.isSample).toBe(false);
        expect(place.imageKey).toBeNull();
        expect(place.createdAt).not.toMatch(/^2020/);
    });

    it.each([
        ['no title', { title: ' ' }],
        ['a pin off the globe', { lat: 91 }],
        ['a day that does not exist', { visitedOn: '2026-02-30' }],
        ['an id that is not a UUIDv7', { id: 'one' }],
    ])('refuses %s', async (_name, fields) => {
        const user = await member('owner');
        await expectError(
            await post(user, input(user, fields)),
            400,
            'invalid_request',
        );
    });

    it("refuses a category that is missing or another user's", async () => {
        const user = await member('owner');
        const other = await member('other');
        for (const categoryId of [newId(), other.categoryIds[0]]) {
            const body = input(user, { categoryId });
            await expectError(
                await post(user, body),
                404,
                'category_not_found',
            );
            expect(await rowCount(body.id)).toBe(0);
        }
    });
});

describe('a retried sync', () => {
    it('answers with the saved place and adds nothing', async () => {
        const user = await member('owner');
        const body = input(user);
        expect((await post(user, body)).status).toBe(201);
        const res = await post(user, { ...body, title: 'Sent again' });
        expect(res.status).toBe(200);
        expect(placeSchema.parse(await res.json()).title).toBe('Blue Lake');
        const events = await db
            .select()
            .from(activityEvents)
            .where(eq(activityEvents.placeId, body.id));
        expect(events).toHaveLength(1);
    });

    it('is safe when both arrive at once', async () => {
        const user = await member('owner');
        const body = input(user);
        const answers = await Promise.all([post(user, body), post(user, body)]);
        for (const res of answers) {
            expect([200, 201]).toContain(res.status);
            expect(placeSchema.parse(await res.json()).id).toBe(body.id);
        }
        expect(await rowCount(body.id)).toBe(1);
    });

    it("can't take over another user's place", async () => {
        const user = await member('owner');
        const other = await member('other');
        const place = await added(user);
        await expectError(
            await post(other, input(other, { id: place.id, title: 'Mine' })),
            409,
            'id_taken',
        );
        expect(await read(user, place.id)).toEqual(place);
    });
});

describe('the plan limit', () => {
    it('refuses a free user at the limit, but not a retry or an edit', async () => {
        const user = await newMember();
        await fillTo(user, PLAN_LIMITS.free.places - 1);
        const last = input(user);
        expect((await post(user, last)).status).toBe(201);

        await expectError(await post(user, input(user)), 403, 'plan_limit');
        expect((await post(user, last)).status).toBe(200);
        expect((await patch(user, last.id, { title: 'New' })).status).toBe(200);
        expect(await list(user)).toHaveLength(PLAN_LIMITS.free.places);

        await db
            .update(users)
            .set({ plan: 'paid' })
            .where(eq(users.id, user.userId));
        await added(user);
    });
});

describe('listing places', () => {
    it("shows only the user's own, the latest added first", async () => {
        const user = await newMember();
        const other = await member('other');
        await added(other, { title: 'Not theirs' });
        expect(await list(user)).toEqual([]);

        // Added second, though visited and captured years earlier.
        const first = await added(user);
        const second = await added(user, {
            visitedOn: '2020-01-01',
            capturedAt: '2020-01-01T12:00:00.000Z',
        });
        await db
            .update(places)
            .set({ createdAt: '2026-07-05T00:00:00.000Z' })
            .where(eq(places.id, first.id));
        expect((await list(user)).map(({ id }) => id)).toEqual([
            second.id,
            first.id,
        ]);
    });
});

describe('editing a place', () => {
    it('changes only what was sent', async () => {
        const user = await member('owner');
        const place = await added(user, {
            addressText: 'Forest Road 12',
            description: 'By the water',
        });
        const changes = {
            title: 'Suttle Lake',
            categoryId: user.categoryIds[1],
            addressText: null,
        };
        const res = await patch(user, place.id, changes);
        expect(res.status).toBe(200);
        const expected = { ...place, ...changes };
        expect(placeSchema.parse(await res.json())).toEqual(expected);
        expect(await read(user, place.id)).toEqual(expected);
    });

    it('refuses fields it does not take, and half a pin', async () => {
        const user = await member('owner');
        const place = await added(user);
        for (const body of [
            {},
            { ownerId: newId() },
            { lat: 10 },
            { imageKey: 'places/someone.webp' },
        ]) {
            await expectError(
                await patch(user, place.id, body),
                400,
                'invalid_request',
            );
        }
        expect(await read(user, place.id)).toEqual(place);
    });

    it("can't move it to another user's category", async () => {
        const user = await member('owner');
        const other = await member('other');
        const place = await added(user);
        await expectError(
            await patch(user, place.id, { categoryId: other.categoryIds[0] }),
            404,
            'category_not_found',
        );
        expect(await read(user, place.id)).toEqual(place);
    });
});

describe('favorites', () => {
    it('can be set and cleared, twice without harm', async () => {
        const user = await member('owner');
        const { id } = await added(user);
        for (const isFavorite of [true, true, false, false]) {
            const res = await send('PUT', `/places/${id}/favorite`, {
                cookie: user.cookie,
                body: { isFavorite },
            });
            expect(res.status).toBe(204);
            expect((await read(user, id)).isFavorite).toBe(isFavorite);
        }
    });
});

const noteInput = (fields: object = {}) => ({
    id: newId(),
    body: 'Bring a bear can',
    capturedAt: '2026-07-04T19:00:00.000Z',
    ...fields,
});

const postNote = (user: Member, placeId: string, body: unknown) =>
    send('POST', `/places/${placeId}/notes`, { cookie: user.cookie, body });

const addedNote = async (
    user: Member,
    placeId: string,
    fields: object = {},
): Promise<Note> => {
    const res = await postNote(user, placeId, noteInput(fields));
    expect(res.status).toBe(201);
    return noteSchema.parse(await res.json());
};

const listNotes = async (user: Member, placeId: string): Promise<Note[]> => {
    const res = await send('GET', `/places/${placeId}/notes`, user);
    expect(res.status).toBe(200);
    return noteListSchema.parse(await res.json()).notes;
};

describe('notes', () => {
    it('are added, and listed with the latest written first', async () => {
        const user = await member('owner');
        const { id } = await added(user);
        const later = await addedNote(user, id, {
            capturedAt: '2026-07-06T08:00:00.000Z',
        });
        // Written first, synced last.
        const earlier = await addedNote(user, id, { body: ' First night ' });
        expect(earlier).toMatchObject({
            body: 'First night',
            placeId: id,
            authorId: user.userId,
        });
        expect(await listNotes(user, id)).toEqual([later, earlier]);
    });

    it('are saved once when a sync is retried', async () => {
        const user = await member('owner');
        const { id } = await added(user);
        const body = noteInput();
        expect((await postNote(user, id, body)).status).toBe(201);
        const res = await postNote(user, id, { ...body, body: 'Again' });
        expect(res.status).toBe(200);
        expect(noteSchema.parse(await res.json()).body).toBe(body.body);
        expect(await listNotes(user, id)).toHaveLength(1);

        // The same id on another place isn't a retry.
        const elsewhere = await added(user);
        await expectError(
            await postNote(user, elsewhere.id, body),
            409,
            'id_taken',
        );
    });

    it('can be edited and deleted', async () => {
        const user = await member('owner');
        const { id } = await added(user);
        const note = await addedNote(user, id);
        const path = `/places/${id}/notes/${note.id}`;
        const res = await send('PATCH', path, {
            cookie: user.cookie,
            body: { body: 'Changed' },
        });
        expect(noteSchema.parse(await res.json())).toEqual({
            ...note,
            body: 'Changed',
        });
        expect((await send('DELETE', path, user)).status).toBe(204);
        expect(await listNotes(user, id)).toEqual([]);
        await expectError(await send('DELETE', path, user), 404, 'not_found');
    });

    it('refuse an empty body', async () => {
        const user = await member('owner');
        const { id } = await added(user);
        await expectError(
            await postNote(user, id, noteInput({ body: ' ' })),
            400,
            'invalid_request',
        );
    });
});

describe('deleting a place', () => {
    it('deletes its notes too, and frees its category', async () => {
        const user = await newMember();
        const place = await added(user);
        await addedNote(user, place.id);
        expect((await send('DELETE', `/places/${place.id}`, user)).status).toBe(
            204,
        );
        expect(await list(user)).toEqual([]);
        expect(
            await db.select().from(notes).where(eq(notes.placeId, place.id)),
        ).toEqual([]);
        await expectError(
            await send('DELETE', `/places/${place.id}`, user),
            404,
            'not_found',
        );
    });
});

/** Every route that names a place, with a body it would accept. */
const routes = (placeId: string, noteId: string) =>
    [
        ['GET', `/places/${placeId}`, undefined],
        ['PATCH', `/places/${placeId}`, { title: 'Mine now' }],
        ['DELETE', `/places/${placeId}`, undefined],
        ['PUT', `/places/${placeId}/favorite`, { isFavorite: true }],
        ['GET', `/places/${placeId}/notes`, undefined],
        ['POST', `/places/${placeId}/notes`, noteInput()],
        ['PATCH', `/places/${placeId}/notes/${noteId}`, { body: 'Mine now' }],
        ['DELETE', `/places/${placeId}/notes/${noteId}`, undefined],
    ] as const;

describe('access', () => {
    it('answers another user 404 on every route, and changes nothing', async () => {
        const user = await member('owner');
        const other = await member('other');
        const place = await added(user);
        const note = await addedNote(user, place.id);
        for (const [method, path, body] of routes(place.id, note.id)) {
            const res = await send(method, path, {
                cookie: other.cookie,
                body,
            });
            await expectError(res, 404, 'not_found');
        }
        expect(await read(user, place.id)).toEqual(place);
        expect(await listNotes(user, place.id)).toEqual([note]);
    });

    it("can't reach another user's note through one's own place", async () => {
        const user = await member('owner');
        const other = await member('other');
        const theirs = await added(user);
        const note = await addedNote(user, theirs.id);
        const own = await added(other);
        for (const method of ['PATCH', 'DELETE']) {
            const res = await send(
                method,
                `/places/${own.id}/notes/${note.id}`,
                {
                    cookie: other.cookie,
                    body: method === 'PATCH' ? { body: 'Mine now' } : undefined,
                },
            );
            await expectError(res, 404, 'not_found');
        }
        expect(await listNotes(user, theirs.id)).toEqual([note]);
    });

    it('answers 404 for an address that is not an id', async () => {
        const user = await member('owner');
        for (const [method, path, body] of routes('nope', 'nope')) {
            const res = await send(method, path, { cookie: user.cookie, body });
            await expectError(res, 404, 'not_found');
        }
    });

    it('needs a session on every route', async () => {
        for (const [method, path, body] of [
            ['GET', '/places', undefined],
            ['POST', '/places', {}],
            ...routes(newId(), newId()),
        ] as const) {
            const res = await send(method, path, { body });
            await expectError(res, 401, 'unauthorized');
        }
    });
});

import { newId } from '@wwt/shared';
import { env } from 'cloudflare:workers';
import { count, eq, sql } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { isOneOf } from './columns';
import { createDb, type Db } from './index';
import { categories, notes, places, users } from './schema';
import { containsText, escapeLike } from './search';

// Hostile input must be stored and matched as plain text, never run as SQL
// (DESIGN.md, SQL safety).

const HOSTILE = [
    "'); drop table users; --",
    "x' or '1'='1",
    '"; delete from places; --',
    "\\'; select * from users; --",
    "Robert'); DROP TABLE notes;--",
    '%_%',
    '\u0000 nul and emoji 🏕️',
    "Ｏ'Ｂrien’s ‘quotes’",
];

let db: Db;

beforeEach(() => {
    db = createDb(env.DB);
});

const tableCounts = async () => ({
    users: (await db.select({ n: count() }).from(users))[0]?.n,
    places: (await db.select({ n: count() }).from(places))[0]?.n,
    notes: (await db.select({ n: count() }).from(notes))[0]?.n,
});

/** A user, category and place whose text fields all hold `text`. */
const addEverything = async (text: string) => {
    const id = newId();
    await db.insert(users).values({
        id,
        displayName: text,
        email: `${id}@example.com`,
        username: `u${id.replaceAll('-', '').slice(-20)}`,
    });
    const categoryId = newId();
    await db
        .insert(categories)
        .values({ id: categoryId, ownerId: id, name: text });
    const placeId = newId();
    await db.insert(places).values({
        id: placeId,
        ownerId: id,
        categoryId,
        title: text,
        description: text,
        addressText: text,
        lat: 44.42,
        lng: -121.86,
        visitedOn: '2026-07-04',
        capturedAt: '2026-07-04T18:30:00.000Z',
    });
    await db.insert(notes).values({
        id: newId(),
        placeId,
        authorId: id,
        body: text,
        capturedAt: '2026-07-04T19:00:00.000Z',
    });
    return { userId: id, placeId };
};

describe('hostile text', () => {
    it.each(HOSTILE)('is stored and read back unchanged: %s', async (text) => {
        const { userId, placeId } = await addEverything(text);
        const [user] = await db
            .select()
            .from(users)
            .where(eq(users.id, userId));
        const [place] = await db
            .select()
            .from(places)
            .where(eq(places.id, placeId));
        const [note] = await db
            .select()
            .from(notes)
            .where(eq(notes.placeId, placeId));
        expect(user?.displayName).toBe(text);
        expect(place?.title).toBe(text);
        expect(place?.description).toBe(text);
        expect(note?.body).toBe(text);
    });

    it.each(HOSTILE)('is matched as a value, never run: %s', async (text) => {
        const before = await tableCounts();
        const found = await db
            .select()
            .from(users)
            .where(eq(users.username, text));
        expect(found).toEqual([]);
        await db
            .delete(places)
            .where(eq(places.title, `${text} (no such place)`));
        expect(await tableCounts()).toEqual(before);
    });

    it.each(HOSTILE)(
        'stays a parameter inside an sql`` template: %s',
        async (text) => {
            const row = await db.get<{ value: string }>(
                sql`select ${text} as value`,
            );
            expect(row.value).toBe(text);
        },
    );
});

describe('containsText', () => {
    it('finds the text anywhere in the column, ignoring ASCII case', async () => {
        const { placeId } = await addEverything('Blue Lake Overlook');
        const found = await db
            .select({ id: places.id })
            .from(places)
            .where(containsText(places.title, 'lake over'));
        expect(found.map((row) => row.id)).toContain(placeId);
    });

    it('treats % and _ as literal characters, not wildcards', async () => {
        const marker = newId();
        const { placeId: literal } = await addEverything(
            `${marker} 100% _shady_`,
        );
        const { placeId: other } = await addEverything(
            `${marker} 100 percent shady`,
        );
        const byPercent = await db
            .select({ id: places.id })
            .from(places)
            .where(containsText(places.title, `${marker} 100%`));
        expect(byPercent.map((row) => row.id)).toEqual([literal]);
        const byUnderscore = await db
            .select({ id: places.id })
            .from(places)
            .where(containsText(places.title, '_shady_'));
        expect(byUnderscore.map((row) => row.id)).toContain(literal);
        expect(byUnderscore.map((row) => row.id)).not.toContain(other);
    });

    it('treats a backslash as a literal character', async () => {
        const marker = newId();
        const { placeId } = await addEverything(`${marker} C:\\maps`);
        const found = await db
            .select({ id: places.id })
            .from(places)
            .where(containsText(places.title, `${marker} C:\\maps`));
        expect(found.map((row) => row.id)).toEqual([placeId]);
    });
});

describe('escapeLike', () => {
    it('escapes the wildcards and the escape character', () => {
        expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\');
        expect(escapeLike('plain text')).toBe('plain text');
    });
});

describe('isOneOf', () => {
    it('refuses values that could break out of the CHECK', () => {
        expect(() => isOneOf(users.plan, ["free') or ('1'='1"])).toThrow(
            /Unexpected enum value/,
        );
        expect(() => isOneOf(users.plan, ['Free'])).toThrow();
        expect(() => isOneOf(users.plan, ['free', 'paid'])).not.toThrow();
    });
});

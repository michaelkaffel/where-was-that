import {
    apiErrorSchema,
    type Category,
    categoryListSchema,
    categorySchema,
    DEFAULT_CATEGORY_NAMES,
    newId,
    PLAN_LIMITS,
} from '@wwt/shared';
import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import {
    authClient,
    db,
    LOCAL,
    sessionCookie,
    userByEmail,
} from '../../test/auth-client';
import * as categoryQueries from '../db/categories';
import { categories, places, users } from '../db/schema';
import app from '../index';

const { freshEmail, signUpVerified } = authClient({
    ipPrefix: '198.51.100',
    emailPrefix: 'sorter',
});

const signedIn = async () => {
    const email = freshEmail();
    const cookie = sessionCookie(await signUpVerified({ email }));
    const user = await userByEmail(email);
    if (user === undefined) throw new Error('No user after sign-up');
    return { cookie, userId: user.id };
};

/** A request as the app's own page sends it. */
const send = (
    method: string,
    path: string,
    { cookie, body }: { cookie?: string; body?: unknown } = {},
) =>
    app.request(
        `${LOCAL}/api/categories${path}`,
        {
            method,
            body: body === undefined ? undefined : JSON.stringify(body),
            headers: {
                origin: LOCAL,
                'sec-fetch-site': 'same-origin',
                'content-type': 'application/json',
                ...(cookie === undefined ? {} : { cookie }),
            },
        },
        env,
    );

const list = async (cookie: string): Promise<Category[]> => {
    const res = await send('GET', '', { cookie });
    expect(res.status).toBe(200);
    return categoryListSchema.parse(await res.json()).categories;
};

const names = async (cookie: string) =>
    (await list(cookie)).map((category) => category.name);

const create = (cookie: string, name: string) =>
    send('POST', '', { cookie, body: { name } });

const created = async (cookie: string, name: string): Promise<Category> => {
    const res = await create(cookie, name);
    expect(res.status).toBe(201);
    return categorySchema.parse(await res.json());
};

const firstDefault = async (cookie: string): Promise<Category> => {
    const [category] = await list(cookie);
    if (category === undefined) throw new Error('No default categories');
    return category;
};

const expectError = async (res: Response, status: number, code: string) => {
    expect(res.status).toBe(status);
    expect(apiErrorSchema.parse(await res.json()).error.code).toBe(code);
};

const addPlace = async (ownerId: string, categoryId: string) => {
    const id = newId();
    await db.insert(places).values({
        id,
        ownerId,
        categoryId,
        title: 'Blue Lake',
        lat: 44.42,
        lng: -121.86,
        visitedOn: '2026-07-04',
        capturedAt: '2026-07-04T18:30:00.000Z',
    });
    return id;
};

describe('the default categories', () => {
    it('are created at sign-up, in order', async () => {
        const { userId } = await signedIn();
        const rows = await db
            .select()
            .from(categories)
            .where(eq(categories.ownerId, userId))
            .orderBy(categories.sortOrder);
        expect(rows.map((row) => row.name)).toEqual([
            ...DEFAULT_CATEGORY_NAMES,
        ]);
        expect(rows.every((row) => row.isDefault)).toBe(true);
    });

    it('are created on listing for an account that has none', async () => {
        const { cookie, userId } = await signedIn();
        await db.delete(categories).where(eq(categories.ownerId, userId));
        // Two tabs at once still make one set.
        await Promise.all([list(cookie), list(cookie)]);
        expect(await names(cookie)).toEqual([...DEFAULT_CATEGORY_NAMES]);
    });

    it("don't fail the sign-up when they can't be written", async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const add = vi
            .spyOn(categoryQueries, 'addDefaultCategories')
            .mockRejectedValueOnce(new Error('D1 is down'));
        const { cookie } = await signedIn();
        expect(add).toHaveBeenCalledOnce();
        expect(log).toHaveBeenCalledOnce();
        expect(await names(cookie)).toEqual([...DEFAULT_CATEGORY_NAMES]);
    });

    it('can be renamed, and stay renamed', async () => {
        const { cookie } = await signedIn();
        const category = await firstDefault(cookie);
        const res = await send('PATCH', `/${category.id}`, {
            cookie,
            body: { name: 'Camps' },
        });
        expect(res.status).toBe(200);
        expect(await names(cookie)).toEqual(['Camps', 'Hikes', 'Overlooks']);
    });

    it("can't be deleted", async () => {
        const { cookie } = await signedIn();
        const category = await firstDefault(cookie);
        await expectError(
            await send('DELETE', `/${category.id}`, { cookie }),
            409,
            'category_is_default',
        );
        expect(await list(cookie)).toHaveLength(3);
    });
});

describe('custom categories', () => {
    it('are added after the others, with the name trimmed', async () => {
        const { cookie } = await signedIn();
        const category = await created(cookie, '  Hot springs ');
        expect(category).toMatchObject({
            name: 'Hot springs',
            isDefault: false,
            sortOrder: 3,
        });
        expect(category).not.toHaveProperty('ownerId');
        await created(cookie, 'Caves');
        expect(await names(cookie)).toEqual([
            ...DEFAULT_CATEGORY_NAMES,
            'Hot springs',
            'Caves',
        ]);
    });

    it('take only a name from the request', async () => {
        const { cookie } = await signedIn();
        const other = await signedIn();
        const res = await send('POST', '', {
            cookie,
            body: { name: 'Lakes', isDefault: true, ownerId: other.userId },
        });
        expect(res.status).toBe(201);
        expect(categorySchema.parse(await res.json()).isDefault).toBe(false);
        expect(await names(cookie)).toContain('Lakes');
        expect(await names(other.cookie)).not.toContain('Lakes');
    });

    it.each([{ name: '   ' }, { name: 'a'.repeat(41) }, {}, undefined])(
        'refuse an invalid body: %j',
        async (body) => {
            const { cookie } = await signedIn();
            await expectError(
                await send('POST', '', { cookie, body }),
                400,
                'invalid_request',
            );
            const { id } = await firstDefault(cookie);
            await expectError(
                await send('PATCH', `/${id}`, { cookie, body }),
                400,
                'invalid_request',
            );
        },
    );

    it('refuse a name the user already has, whatever its case', async () => {
        const { cookie } = await signedIn();
        await expectError(
            await create(cookie, 'HIKES'),
            409,
            'category_name_taken',
        );
        const lakes = await created(cookie, 'Lakes');
        await expectError(
            await send('PATCH', `/${lakes.id}`, {
                cookie,
                body: { name: 'hikes' },
            }),
            409,
            'category_name_taken',
        );
        // Changing only its own case is fine.
        const res = await send('PATCH', `/${lakes.id}`, {
            cookie,
            body: { name: 'LAKES' },
        });
        expect(res.status).toBe(200);
    });

    it('can be deleted once empty', async () => {
        const { cookie, userId } = await signedIn();
        const { id } = await created(cookie, 'Lakes');
        const placeId = await addPlace(userId, id);
        await expectError(
            await send('DELETE', `/${id}`, { cookie }),
            409,
            'category_not_empty',
        );
        expect(await names(cookie)).toContain('Lakes');

        await db.delete(places).where(eq(places.id, placeId));
        expect((await send('DELETE', `/${id}`, { cookie })).status).toBe(204);
        expect(await names(cookie)).not.toContain('Lakes');
    });
});

describe('the plan limit', () => {
    const fill = async (cookie: string) => {
        for (let i = 1; i <= PLAN_LIMITS.free.customCategories; i++) {
            await created(cookie, `Custom ${i}`);
        }
    };

    it('refuses a free user at the limit, until one is deleted', async () => {
        const { cookie } = await signedIn();
        await fill(cookie);
        await expectError(await create(cookie, 'One more'), 403, 'plan_limit');
        const last = (await list(cookie)).at(-1);
        await send('DELETE', `/${last?.id}`, { cookie });
        await created(cookie, 'One more');
    });

    it('reads the plan from the database at that moment', async () => {
        const { cookie, userId } = await signedIn();
        await fill(cookie);
        const setPlan = (plan: 'free' | 'paid') =>
            db.update(users).set({ plan }).where(eq(users.id, userId));
        await setPlan('paid');
        await created(cookie, 'Fourth');
        // A lapsed plan keeps everything and only blocks adding.
        await setPlan('free');
        await expectError(await create(cookie, 'Fifth'), 403, 'plan_limit');
        expect(await names(cookie)).toContain('Fourth');
    });
});

describe('access', () => {
    it("hides another user's categories", async () => {
        const owner = await signedIn();
        const other = await signedIn();
        const { id } = await created(owner.cookie, 'Secret spots');

        expect(await names(other.cookie)).not.toContain('Secret spots');
        await expectError(
            await send('PATCH', `/${id}`, {
                cookie: other.cookie,
                body: { name: 'Mine now' },
            }),
            404,
            'not_found',
        );
        await expectError(
            await send('DELETE', `/${id}`, { cookie: other.cookie }),
            404,
            'not_found',
        );
        expect(await names(owner.cookie)).toContain('Secret spots');
    });

    it('answers 404 for an id that matches nothing', async () => {
        const { cookie } = await signedIn();
        for (const id of [newId(), 'not-an-id']) {
            await expectError(
                await send('DELETE', `/${id}`, { cookie }),
                404,
                'not_found',
            );
            await expectError(
                await send('PATCH', `/${id}`, {
                    cookie,
                    body: { name: 'Lakes' },
                }),
                404,
                'not_found',
            );
        }
    });

    it.each([
        ['GET', ''],
        ['POST', ''],
        ['PATCH', `/${newId()}`],
        ['DELETE', `/${newId()}`],
    ])('needs a session: %s %s', async (method, path) => {
        const body = method === 'GET' ? undefined : { name: 'Lakes' };
        await expectError(
            await send(method, path, { body }),
            401,
            'unauthorized',
        );
    });
});

import { type AdminUser, adminUserPageSchema, newId } from '@wwt/shared';
import { env } from 'cloudflare:test';
import { eq, like } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { expectError, send, type SignedInUser } from '../../test/api-client';
import {
    authClient,
    db,
    sessionCookie,
    userByEmail,
} from '../../test/auth-client';
import { setAdminQuery } from '../db/admin';
import { categories, places, sessions, users } from '../db/schema';

// The admin panel: who gets in, and what they can do (DESIGN.md, Admin panel).

// One client for sign-ups and resets: each has a mailbox, and the last made
// gets all the mail.
const { freshEmail, signUpVerified, emailsTo, linkTo } = authClient({
    ipPrefix: '198.18.15',
    emailPrefix: 'admin',
});

const signedIn = async (): Promise<SignedInUser> => {
    const email = freshEmail();
    const cookie = sessionCookie(await signUpVerified({ email }));
    const user = await userByEmail(email);
    if (user === undefined) throw new Error('No user after sign-up');
    return { cookie, userId: user.id };
};

let made: Promise<[SignedInUser, SignedInUser]> | undefined;
let admin: SignedInUser;
let sam: SignedInUser;

/** Accounts nobody signs in to, so without the cost of a password hash. */
const addUser = async (username: string, fields = {}) => {
    const id = newId();
    await db.insert(users).values({
        id,
        username,
        displayName: `Extra ${username}`,
        email: `${username}@extra.example`,
        ...fields,
    });
    return id;
};

beforeEach(async () => {
    made ??= Promise.all([signedIn(), signedIn()]);
    [admin, sam] = await made;
    await db.delete(users).where(like(users.email, '%.example'));
    await db.delete(places);
    for (const [{ userId }, username, isAdmin] of [
        [admin, 'the_admin', true],
        [sam, 'sam_w', false],
    ] as const) {
        await db
            .update(users)
            .set({ username, isAdmin, plan: 'free' })
            .where(eq(users.id, userId));
        await db
            .update(sessions)
            .set({ createdAt: new Date().toISOString() })
            .where(eq(sessions.userId, userId));
    }
});

const list = async (query = '') => {
    const res = await send('GET', `/admin/users${query}`, admin);
    expect(res.status).toBe(200);
    return adminUserPageSchema.parse(await res.json());
};
const names = (items: AdminUser[]) => items.map(({ username }) => username);
const find = async (id: string) => {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
};
const setPlan = (id: string, plan: string, by: { cookie?: string } = admin) =>
    send('PUT', `/admin/users/${id}/plan`, { ...by, body: { plan } });
const remove = (id: string, by: { cookie?: string } = admin) =>
    send('DELETE', `/admin/users/${id}`, by);

const sendReset = (id: string, by: { cookie?: string } = admin) =>
    send('POST', `/admin/users/${id}/password-reset`, by);

describe('the admin routes', () => {
    it('don’t exist for anyone else', async () => {
        const target = await addUser('target');
        const all = (by: { cookie?: string }) =>
            Promise.all([
                send('GET', '/admin/users', by),
                setPlan(target, 'paid', by),
                remove(target, by),
                sendReset(target, by),
            ]);
        for (const res of await all(sam)) {
            await expectError(res, 404, 'not_found');
        }
        for (const res of await all({})) {
            await expectError(res, 401, 'unauthorized');
        }
        expect((await find(target))?.plan).toBe('free');
        expect(emailsTo('target@extra.example')).toEqual([]);
    });

    it('close as soon as the role is removed', async () => {
        await list();
        await db
            .update(users)
            .set({ isAdmin: false })
            .where(eq(users.id, admin.userId));
        await expectError(
            await send('GET', '/admin/users', admin),
            404,
            'not_found',
        );
    });
});

describe('the list of users', () => {
    it('has each account’s details and how many places it has', async () => {
        const [category] = await db
            .select({ id: categories.id })
            .from(categories)
            .where(eq(categories.ownerId, sam.userId));
        for (const title of ['Blue Lake', 'The Ridge']) {
            await db.insert(places).values({
                id: newId(),
                ownerId: sam.userId,
                categoryId: category?.id ?? '',
                title,
                lat: 44.42,
                lng: -121.8,
                visitedOn: '2026-07-04',
                capturedAt: '2026-07-04T18:30:00.000Z',
            });
        }
        const res = await send('GET', '/admin/users?q=sam_w', admin);
        const text = await res.text();
        const { items } = adminUserPageSchema.parse(JSON.parse(text));
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({
            id: sam.userId,
            emailVerified: true,
            plan: 'free',
            isAdmin: false,
            placeCount: 2,
        });
        // A count, never what they are.
        expect(text).not.toContain('Blue Lake');
        expect((await list('?q=the_admin')).items[0]?.placeCount).toBe(0);
    });

    it('finds part of a name, username or email, taken literally', async () => {
        await addUser('kit_b', { displayName: 'Kit Brooks' });
        await addUser('kitxb', { email: 'other@lake.example' });
        expect(names((await list('?q=BROOKS')).items)).toEqual(['kit_b']);
        expect(names((await list('?q=lake.ex')).items)).toEqual(['kitxb']);
        expect(names((await list('?q=kit_b')).items)).toEqual(['kit_b']);
        expect((await list('?q=nobody')).items).toEqual([]);
    });

    it('leaves out the welcome friend, and comes a page at a time', async () => {
        await addUser('extra_1');
        await addUser('extra_2');
        await addUser('system_1', { isSystem: true });
        const first = await list('?q=extra.example&limit=1');
        expect(names(first.items)).toEqual(['extra_2']);
        const last = await list(
            `?q=extra.example&limit=1&before=${first.nextCursor ?? ''}`,
        );
        expect(names(last.items)).toEqual(['extra_1']);
        expect(last.nextCursor).toBeNull();
    });
});

describe('changing a plan', () => {
    it('takes effect, both ways', async () => {
        expect((await setPlan(sam.userId, 'paid')).status).toBe(204);
        expect((await find(sam.userId))?.plan).toBe('paid');
        expect((await setPlan(sam.userId, 'free')).status).toBe(204);
        expect((await find(sam.userId))?.plan).toBe('free');
    });

    it('refuses other plans, unknown users and system accounts', async () => {
        await expectError(
            await setPlan(sam.userId, 'gold'),
            400,
            'invalid_request',
        );
        await expectError(await setPlan(newId(), 'paid'), 404, 'not_found');
        const system = await addUser('system_1', { isSystem: true });
        await expectError(await setPlan(system, 'paid'), 404, 'not_found');
    });
});

describe('a password reset', () => {
    it('emails the person a link, and tells the admin nothing', async () => {
        const id = await addUser('forgetful');
        const res = await sendReset(id);
        expect(res.status).toBe(204);
        expect(await res.text()).toBe('');
        const email = 'forgetful@extra.example';
        expect(emailsTo(email).map(({ subject }) => subject)).toEqual([
            'Reset your Where Was That password',
        ]);
        const link = linkTo(email);
        expect(link.pathname).toMatch(/^\/api\/auth\/reset-password\/.+/);
        expect(link.searchParams.get('callbackURL')).toBe('/reset-password');
    });

    it('stops at the limit for one account', async () => {
        const id = await addUser('popular');
        let res = await sendReset(id);
        for (let sent = 1; res.status === 204 && sent < 30; sent++) {
            res = await sendReset(id);
        }
        expect(res.headers.get('Retry-After')).toBe('60');
        await expectError(res, 429, 'rate_limited');
    });

    it('refuses unknown users and system accounts', async () => {
        await expectError(await sendReset(newId()), 404, 'not_found');
        const system = await addUser('system_1', { isSystem: true });
        await expectError(await sendReset(system), 404, 'not_found');
    });
});

describe('deleting an account', () => {
    it('removes it, with its photos', async () => {
        const id = await addUser('leaving');
        const mine = `photos/${id}/a/display.webp`;
        const other = `photos/${sam.userId}/a/display.webp`;
        await env.PHOTOS.put(mine, 'x');
        await env.PHOTOS.put(other, 'x');
        expect((await remove(id)).status).toBe(204);
        expect(await find(id)).toBeUndefined();
        await expect.poll(() => env.PHOTOS.head(mine)).toBeNull();
        expect(await env.PHOTOS.head(other)).not.toBeNull();
        await expectError(await remove(id), 404, 'not_found');
    });

    it('needs a sign-in in the last 5 minutes', async () => {
        const id = await addUser('staying');
        await db
            .update(sessions)
            .set({ createdAt: new Date(Date.now() - 301_000).toISOString() })
            .where(eq(sessions.userId, admin.userId));
        await expectError(await remove(id), 403, 'recent_sign_in_needed');
        expect(await find(id)).toBeDefined();
        // Looking around doesn't.
        await list();
    });

    it('refuses admins, themselves included, and system accounts', async () => {
        const other = await addUser('admin_2', { isAdmin: true });
        const system = await addUser('system_1', { isSystem: true });
        await expectError(await remove(other), 403, 'user_is_admin');
        await expectError(await remove(admin.userId), 403, 'user_is_admin');
        await expectError(await remove(system), 404, 'not_found');
        expect(await find(other)).toBeDefined();
        expect(await find(system)).toBeDefined();
    });
});

describe('the command that makes admins', () => {
    it('changes only that account, once its email is confirmed', async () => {
        const id = await addUser('kit_b');
        expect(await setAdminQuery(db, 'kit_b', true)).toEqual([]);
        await db
            .update(users)
            .set({ emailVerified: true })
            .where(eq(users.id, id));
        expect(await setAdminQuery(db, 'kit_b', true)).toHaveLength(1);
        expect((await find(id))?.isAdmin).toBe(true);
        expect((await find(sam.userId))?.isAdmin).toBe(false);
        await setAdminQuery(db, 'kit_b', false);
        expect((await find(id))?.isAdmin).toBe(false);
    });
});

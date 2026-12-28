import { newId } from '@wwt/shared';
import { createScheduledController, env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../test/auth-client';
import {
    categories,
    friendRequests,
    places,
    sessions,
    users,
    verifications,
} from '../db/schema';
import worker from '../worker';

// The hourly cleanup (DESIGN.md, Demo mode, Authentication for ended
// sign-ins, and Friends and sharing for old requests), run as the schedule does.

const HOUR_MS = 60 * 60 * 1000;

const fromNow = (hours: number) =>
    new Date(Date.now() + hours * HOUR_MS).toISOString();

/** An account with a place, a photo and an avatar; a demo if it has an end. */
const addAccount = async (demoExpiresAt: string | null) => {
    const id = newId();
    const username = `u_${id.replaceAll('-', '').slice(-20)}`;
    await db.insert(users).values({
        id,
        username,
        displayName: 'Someone',
        email: `${username}@example.com`,
        isDemo: demoExpiresAt !== null,
        demoExpiresAt,
    });
    const categoryId = newId();
    await db
        .insert(categories)
        .values({ id: categoryId, ownerId: id, name: 'Hikes' });
    const imageKey = `photos/${id}/${newId()}`;
    await db.insert(places).values({
        id: newId(),
        ownerId: id,
        categoryId,
        title: 'Somewhere',
        lat: 44,
        lng: -121,
        visitedOn: '2026-07-04',
        capturedAt: '2026-07-04T12:00:00.000Z',
        imageKey,
    });
    for (const key of [
        `${imageKey}/display`,
        `${imageKey}/thumbnail`,
        `photos/${id}/avatar-${newId()}`,
    ]) {
        await env.PHOTOS.put(key, 'a photo');
    }
    return id;
};

/** How much is left of an account: its row, places and files. */
const leftOf = async (id: string) => ({
    users: (await db.select().from(users).where(eq(users.id, id))).length,
    places: (await db.select().from(places).where(eq(places.ownerId, id)))
        .length,
    files: (await env.PHOTOS.list({ prefix: `photos/${id}/` })).objects.length,
});

const ALL = { users: 1, places: 1, files: 3 };
const NOTHING = { users: 0, places: 0, files: 0 };

const runSchedule = (withEnv: Env = env) =>
    worker.scheduled(createScheduledController(), withEnv);

let log: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    log = vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => {
    vi.restoreAllMocks();
});

describe('the hourly cleanup', () => {
    it('deletes expired demos with their files, and nothing else', async () => {
        const expired = await addAccount(fromNow(-1));
        const running = await addAccount(fromNow(1));
        const real = await addAccount(null);
        await runSchedule();
        expect(await leftOf(expired)).toEqual(NOTHING);
        expect(await leftOf(running)).toEqual(ALL);
        expect(await leftOf(real)).toEqual(ALL);
        expect(log).toHaveBeenCalledWith('DemoCleanup', {
            expired: 1,
            deleted: 1,
        });
    });

    it('deletes sign-ins and emailed links that have ended, and no others', async () => {
        const userId = await addAccount(null);
        const add = async (hours: number) => {
            const id = newId();
            const expiresAt = fromNow(hours);
            await db.batch([
                db.insert(sessions).values({
                    id,
                    userId,
                    token: id,
                    expiresAt,
                    ipAddress: '203.0.113.7',
                    userAgent: 'A browser',
                }),
                db.insert(verifications).values({
                    id,
                    identifier: id,
                    value: 'a link',
                    expiresAt,
                }),
            ]);
            return id;
        };
        const ended = await add(-1);
        const current = await add(1);
        await runSchedule();
        for (const table of [sessions, verifications]) {
            const ids = (await db.select({ id: table.id }).from(table)).map(
                ({ id }) => id,
            );
            expect(ids).toContain(current);
            expect(ids).not.toContain(ended);
        }
        // The account itself is untouched.
        expect(await leftOf(userId)).toEqual(ALL);
    });

    it('deletes friend requests after 30 days, with the email in each', async () => {
        const senderId = await addAccount(null);
        const add = async (days: number, sentTo: string) => {
            await db.insert(friendRequests).values({
                id: newId(),
                senderId,
                sentTo,
                createdAt: fromNow(-24 * days),
            });
        };
        await add(31, 'old@example.com');
        await add(29, 'recent@example.com');
        await runSchedule();
        expect(
            await db
                .select({ sentTo: friendRequests.sentTo })
                .from(friendRequests)
                .where(eq(friendRequests.senderId, senderId)),
        ).toEqual([{ sentTo: 'recent@example.com' }]);
    });

    it('is quiet when there’s nothing to delete', async () => {
        await runSchedule();
        expect(log).not.toHaveBeenCalled();
    });

    it('keeps a demo whose files it couldn’t delete, for the next run', async () => {
        const stuck = await addAccount(fromNow(-2));
        const other = await addAccount(fromNow(-1));
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        const PHOTOS = {
            list: (options: R2ListOptions) =>
                options.prefix?.includes(stuck)
                    ? Promise.reject(new Error('R2 is down'))
                    : env.PHOTOS.list(options),
            delete: (keys: string[]) => env.PHOTOS.delete(keys),
        } as unknown as R2Bucket;
        await runSchedule({ ...env, PHOTOS });
        expect(await leftOf(stuck)).toEqual(ALL);
        expect(await leftOf(other)).toEqual(NOTHING);
        expect(error).toHaveBeenCalledOnce();

        await runSchedule();
        expect(await leftOf(stuck)).toEqual(NOTHING);
    });
});

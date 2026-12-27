import {
    acceptInviteResultSchema,
    INVITE_DAYS,
    INVITES_PER_DAY,
    type Invite,
    inviteDetailsSchema,
    inviteSchema,
} from '@wwt/shared';
import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import {
    expectError,
    send,
    type SignedInUser,
    userFactory,
} from '../../test/api-client';
import { db, LOCAL } from '../../test/auth-client';
import { friendRequests, friendships, invites, users } from '../db/schema';
import app from '../index';

// Personal invite links (DESIGN.md, Friends and sharing).

const { TEST_JPEG } = env as typeof env & { TEST_JPEG: ArrayBuffer };

const signedIn = userFactory({ ipPrefix: '198.18.9', emailPrefix: 'host' });

let made: Promise<[SignedInUser, SignedInUser, SignedInUser]> | undefined;
let sam: SignedInUser;
let alex: SignedInUser;
let kit: SignedInUser;

beforeEach(async () => {
    // Signing up costs a password hash, so the tests share three people.
    made ??= Promise.all([signedIn(), signedIn(), signedIn()]);
    [sam, alex, kit] = await made;
    await db.delete(invites);
    await db.delete(friendships);
    await db.delete(friendRequests);
});

const invite = async (by: SignedInUser): Promise<Invite> => {
    const res = await send('POST', '/invites', by);
    expect(res.status).toBe(201);
    return inviteSchema.parse(await res.json());
};
const look = (token: string) =>
    send('POST', '/invites/look', { body: { token } });
const accept = (by: SignedInUser, token: string) =>
    send('POST', '/invites/accept', { ...by, body: { token } });
const accepted = async (by: SignedInUser, token: string) => {
    const res = await accept(by, token);
    expect(res.status).toBe(200);
    return acceptInviteResultSchema.parse(await res.json()).status;
};
const areFriends = async (a: SignedInUser, b: SignedInUser) => {
    const res = await send('GET', '/friends', a);
    return (await res.text()).includes(b.userId);
};
const block = (by: SignedInUser, who: SignedInUser) =>
    send('POST', `/blocks/${who.userId}`, by);

describe('invite links', () => {
    it('make friends of the two, once', async () => {
        const { token, expiresAt } = await invite(sam);
        const days = (Date.parse(expiresAt) - Date.now()) / 86_400_000;
        expect(days).toBeCloseTo(INVITE_DAYS, 2);
        expect(await accepted(alex, token)).toBe('accepted');
        expect(await areFriends(sam, alex)).toBe(true);
        expect(await areFriends(alex, sam)).toBe(true);

        await expectError(await accept(kit, token), 404, 'invite_gone');
        await expectError(await look(token), 404, 'invite_gone');
        expect(await areFriends(sam, kit)).toBe(false);
        // Nor for the same person, after they've been unfriended.
        await send('DELETE', `/friends/${alex.userId}`, sam);
        await expectError(await accept(alex, token), 404, 'invite_gone');
        expect(await areFriends(sam, alex)).toBe(false);
    });

    it('let only one of two people through at the same moment', async () => {
        const { token } = await invite(sam);
        const answers = await Promise.all([
            accept(alex, token),
            accept(kit, token),
        ]);
        expect(answers.map((res) => res.status).sort()).toEqual([200, 404]);
        expect(await db.$count(friendships)).toBe(1);
    });

    it('show whoever holds one who it’s from, and never an email', async () => {
        const [user] = await db
            .select()
            .from(users)
            .where(eq(users.id, sam.userId));
        const { token } = await invite(sam);
        const res = await look(token);
        expect(res.status).toBe(200);
        const text = await res.text();
        expect(text).not.toContain('@');
        expect(inviteDetailsSchema.parse(JSON.parse(text))).toEqual({
            inviter: {
                id: sam.userId,
                username: user?.username,
                displayName: user?.displayName,
                avatarKey: null,
            },
            photo: null,
        });
    });

    it('carry the inviter’s photo', async () => {
        const key = `photos/${sam.userId}/avatar-test`;
        await env.PHOTOS.put(key, TEST_JPEG);
        const setKey = (avatarKey: string | null) =>
            db.update(users).set({ avatarKey }).where(eq(users.id, sam.userId));
        await setKey(key);
        const { token } = await invite(sam);
        const { photo } = inviteDetailsSchema.parse(
            await (await look(token)).json(),
        );
        await setKey(null);
        const [type, base64 = ''] = (photo ?? '').split(',');
        expect(type).toBe('data:image/jpeg;base64');
        expect(atob(base64).length).toBe(TEST_JPEG.byteLength);
    });

    it('store only a hash of the token', async () => {
        const { token } = await invite(sam);
        const rows = await db.select().from(invites);
        expect(rows).toHaveLength(1);
        expect(JSON.stringify(rows)).not.toContain(token);
        const [row] = rows;
        // What's stored isn't a working token itself.
        await expectError(
            await accept(alex, row?.tokenHash ?? ''),
            404,
            'invite_gone',
        );
    });

    it('expire', async () => {
        const { token } = await invite(sam);
        await db.update(invites).set({ expiresAt: new Date().toISOString() });
        await expectError(await look(token), 404, 'invite_gone');
        await expectError(await accept(alex, token), 404, 'invite_gone');
        await invite(sam);
        expect(await db.$count(invites)).toBe(1);
    });

    it('settle requests waiting between the two', async () => {
        const [user] = await db
            .select({ username: users.username })
            .from(users)
            .where(eq(users.id, sam.userId));
        await send('POST', '/friends/requests', {
            ...alex,
            body: { to: user?.username },
        });
        expect(await accepted(alex, (await invite(sam)).token)).toBe(
            'accepted',
        );
        expect(await db.$count(friendRequests)).toBe(0);
    });

    it('stay unused by the inviter and by friends', async () => {
        const first = await invite(sam);
        await expectError(
            await accept(sam, first.token),
            400,
            'invite_is_yours',
        );
        await accepted(alex, first.token);
        const second = await invite(sam);
        expect(await accepted(alex, second.token)).toBe('already_friends');
        expect(await accepted(kit, second.token)).toBe('accepted');
    });

    it('don’t get around a block', async () => {
        await accepted(alex, (await invite(sam)).token);
        await block(sam, alex);
        const { token } = await invite(sam);
        // The blocked person isn't told why.
        await expectError(await accept(alex, token), 404, 'invite_gone');
        await expectError(
            await accept(sam, (await invite(alex)).token),
            409,
            'blocked_by_you',
        );
        expect(await areFriends(sam, alex)).toBe(false);
        // Still good for someone else.
        expect(await accepted(kit, token)).toBe('accepted');
    });

    it('are limited per day', async () => {
        for (let i = 0; i < INVITES_PER_DAY; i += 1) await invite(sam);
        await expectError(
            await send('POST', '/invites', sam),
            429,
            'invite_limit',
        );
        await invite(alex);
    });

    it('can’t be made or accepted signed out, and only a token will do', async () => {
        const { token } = await invite(sam);
        await expectError(await send('POST', '/invites'), 401, 'unauthorized');
        await expectError(
            await send('POST', '/invites/accept', { body: { token } }),
            401,
            'unauthorized',
        );
        await expectError(await look('short'), 400, 'invalid_request');
        await expectError(await accept(alex, 'short'), 400, 'invalid_request');
    });

    it('can’t be looked up without end', async () => {
        const res = await app.request(
            `${LOCAL}/api/invites/look`,
            {
                method: 'POST',
                body: '{}',
                headers: { origin: LOCAL, 'content-type': 'application/json' },
            },
            {
                ...env,
                INVITE_RATE_LIMIT: {
                    limit: () => Promise.resolve({ success: false }),
                },
            },
        );
        await expectError(res, 429, 'rate_limited');
    });
});

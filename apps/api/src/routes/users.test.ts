import {
    AVATAR_MAX_BYTES,
    AVATAR_PIXELS,
    avatarChangeSchema,
} from '@wwt/shared';
import { env } from 'cloudflare:test';
import { describe, expect, it, vi } from 'vitest';
import {
    expectError,
    send,
    type SignedInUser,
    userFactory,
} from '../../test/api-client';
import { LOCAL } from '../../test/auth-client';
import app from '../index';

// Avatars (DESIGN.md, Account settings), against a local R2.

const signedIn = userFactory({ ipPrefix: '192.0.2', emailPrefix: 'avatar' });
const { TEST_JPEG } = env as typeof env & { TEST_JPEG: ArrayBuffer };

// Sign-ups are slow (password hashing), so most tests share two users.
const shared = new Map<string, Promise<SignedInUser>>();
const member = (name: 'owner' | 'other') => {
    const made = shared.get(name) ?? signedIn();
    shared.set(name, made);
    return made;
};

const webp = (length = 64) => {
    const bytes = new Uint8Array(length);
    bytes.set(new TextEncoder().encode('RIFF....WEBP'));
    return new File([bytes], 'avatar');
};

const upload = (cookie: string | undefined, avatar: File = webp()) => {
    const body = new FormData();
    body.set('avatar', avatar);
    return app.request(
        `${LOCAL}/api/users/me/avatar`,
        {
            method: 'PUT',
            body,
            headers: {
                origin: LOCAL,
                'sec-fetch-site': 'same-origin',
                ...(cookie === undefined ? {} : { cookie }),
            },
        },
        env,
    );
};

const keyFrom = async (res: Response) => {
    expect(res.status).toBe(200);
    return avatarChangeSchema.parse(await res.json()).avatarKey;
};

const uploaded = async (user: SignedInUser, avatar?: File) => {
    const key = await keyFrom(await upload(user.cookie, avatar));
    if (key === null) throw new Error('No avatar key');
    return key;
};

const sessionAvatar = async (user: SignedInUser) => {
    const res = await send('GET', '/auth/get-session', user);
    const { user: seen } = await res.json<{
        user: { avatarKey: string | null };
    }>();
    return seen.avatarKey;
};

/** Cleanup runs after the response, so it's waited for. */
const expectGone = (key: string) =>
    vi.waitFor(async () => expect(await env.PHOTOS.head(key)).toBeNull());

describe('avatars', () => {
    it('are stored under a key the server made, and served back', async () => {
        const user = await member('owner');
        const key = await uploaded(user);
        expect(key).toMatch(new RegExp(`^photos/${user.userId}/avatar-`));
        expect(await sessionAvatar(user)).toBe(key);

        const res = await send('GET', `/users/${user.userId}/avatar`, user);
        expect(res.status).toBe(200);
        expect(res.headers.get('content-type')).toBe('image/webp');
        expect(res.headers.get('cache-control')).toMatch(/^private,/);
        expect((await res.arrayBuffer()).byteLength).toBe(64);
    });

    it('from iPhones become WebP', async () => {
        const user = await member('owner');
        const key = await uploaded(user, new File([TEST_JPEG], 'avatar'));
        const stored = await env.PHOTOS.head(key);
        expect(stored?.httpMetadata?.contentType).toBe('image/webp');
    });

    it('refuses files that are too large, or not a photo', async () => {
        const user = await member('owner');
        expect((await upload(user.cookie, webp(AVATAR_MAX_BYTES))).status).toBe(
            200,
        );
        await expectError(
            await upload(user.cookie, webp(AVATAR_MAX_BYTES + 1)),
            413,
            'payload_too_large',
        );
        await expectError(
            await upload(user.cookie, new File(['<svg/>'], 'avatar')),
            400,
            'invalid_photo',
        );
        // A real JPEG, larger than an avatar on one side.
        const wide = TEST_JPEG.slice(0);
        const view = new DataView(wide);
        for (let at = 2; at < wide.byteLength; at += 1) {
            if (view.getUint16(at) === 0xffc0) {
                view.setUint16(at + 7, AVATAR_PIXELS + 1);
                break;
            }
        }
        await expectError(
            await upload(user.cookie, new File([wide], 'avatar')),
            400,
            'invalid_photo',
        );
    });

    it('replaces the old one, can be removed, and deletes the files', async () => {
        const user = await member('owner');
        const first = await uploaded(user);
        const second = await uploaded(user);
        await expectGone(first);
        expect(await env.PHOTOS.head(second)).not.toBeNull();

        const res = await send('DELETE', '/users/me/avatar', user);
        expect(await keyFrom(res)).toBeNull();
        await expectGone(second);
        expect(await sessionAvatar(user)).toBeNull();
        await expectError(
            await send('GET', `/users/${user.userId}/avatar`, user),
            404,
            'not_found',
        );
    });

    it("refuses another user, and someone who isn't signed in", async () => {
        const owner = await member('owner');
        const other = await member('other');
        const key = await uploaded(owner);
        const path = `/users/${owner.userId}/avatar`;
        await expectError(await send('GET', path, other), 404, 'not_found');
        await expectError(await send('GET', path), 401, 'unauthorized');
        await expectError(await upload(undefined), 401, 'unauthorized');
        await expectError(
            await send('DELETE', '/users/me/avatar'),
            401,
            'unauthorized',
        );
        // There is no way to name someone else's when changing one.
        await expectError(await send('DELETE', path, other), 404, 'not_found');
        await send('DELETE', '/users/me/avatar', other);
        expect(await env.PHOTOS.head(key)).not.toBeNull();
    });

    it('goes when the account is deleted', async () => {
        const user = await signedIn();
        const key = await uploaded(user);
        const res = await send('POST', '/auth/delete-user', {
            cookie: user.cookie,
            body: {},
        });
        expect(res.status).toBe(200);
        await expectGone(key);
    });
});

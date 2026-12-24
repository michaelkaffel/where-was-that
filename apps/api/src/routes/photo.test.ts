import {
    newId,
    PHOTO_MAX_BYTES,
    type PhotoSize,
    type Place,
    placeSchema,
} from '@wwt/shared';
import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import {
    expectError,
    send,
    type SignedInUser,
    userFactory,
} from '../../test/api-client';
import { db, LOCAL } from '../../test/auth-client';
import { categories, places } from '../db/schema';
import app from '../index';
import { sniffType } from '../photos/storage';
import { jpegSize } from '../photos/webp';

// A place's photo (DESIGN.md, Image optimization), against a local R2.

const signedIn = userFactory({ ipPrefix: '198.51.100', emailPrefix: 'photo' });

// Sign-ups are slow (password hashing), so most tests share two users.
const shared = new Map<string, Promise<SignedInUser>>();
const member = (name: 'owner' | 'other') => {
    const made = shared.get(name) ?? signedIn();
    shared.set(name, made);
    return made;
};

const WEBP = [...new TextEncoder().encode('RIFF....WEBP')];
const { TEST_JPEG } = env as typeof env & { TEST_JPEG: ArrayBuffer };
const SVG = [...new TextEncoder().encode('<svg onload="alert(1)"/>')];

const file = (start: number[], length = 64, type = 'image/webp') => {
    const bytes = new Uint8Array(length);
    bytes.set(start.slice(0, length));
    return new File([bytes], 'photo', { type });
};

const addPlace = async (user: SignedInUser): Promise<Place> => {
    const [category] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.ownerId, user.userId));
    const res = await send('POST', '/places', {
        cookie: user.cookie,
        body: {
            id: newId(),
            categoryId: category?.id,
            title: 'Blue Lake',
            lat: 44.42,
            lng: -121.86,
            visitedOn: '2026-07-04',
            capturedAt: '2026-07-04T18:30:00.000Z',
        },
    });
    return placeSchema.parse(await res.json());
};

const upload = (
    cookie: string | undefined,
    placeId: string,
    files: Partial<Record<PhotoSize, File>> = {
        display: file(WEBP),
        thumbnail: file(WEBP, 32),
    },
) => {
    const body = new FormData();
    for (const [size, each] of Object.entries(files)) body.set(size, each);
    return app.request(
        `${LOCAL}/api/places/${placeId}/photo`,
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

const uploaded = async (user: SignedInUser, placeId: string) => {
    const res = await upload(user.cookie, placeId);
    expect(res.status).toBe(200);
    const { imageKey } = placeSchema.parse(await res.json());
    if (imageKey === null) throw new Error('No image key');
    return imageKey;
};

const stored = async (prefix: string) =>
    (await env.PHOTOS.list({ prefix })).objects.map(({ key }) => key);

/** Cleanup runs after the response, so it's waited for. */
const expectGone = (prefix: string) =>
    vi.waitFor(async () => expect(await stored(prefix)).toEqual([]));

describe('a place’s photo', () => {
    it('is stored under a key the server made, and served back', async () => {
        const user = await member('owner');
        const place = await addPlace(user);
        const res = await upload(user.cookie, place.id, {
            display: file(WEBP),
            thumbnail: file(WEBP, 32),
        });
        expect(res.status).toBe(200);
        const { imageKey } = placeSchema.parse(await res.json());
        expect(imageKey).toMatch(new RegExp(`^photos/${user.userId}/`));

        const display = await send(
            'GET',
            `/places/${place.id}/photo/display`,
            user,
        );
        expect(display.status).toBe(200);
        expect(display.headers.get('content-type')).toBe('image/webp');
        expect(display.headers.get('x-content-type-options')).toBe('nosniff');
        // Never in a cache other people share.
        expect(display.headers.get('cache-control')).toMatch(/^private,/);
        expect(display.headers.get('vary')).toBe('Cookie');
        expect((await display.arrayBuffer()).byteLength).toBe(64);

        const thumbnail = await send(
            'GET',
            `/places/${place.id}/photo/thumbnail`,
            user,
        );
        expect(thumbnail.headers.get('content-type')).toBe('image/webp');
        expect((await thumbnail.arrayBuffer()).byteLength).toBe(32);
    });

    it('converts a JPEG, as iPhones send, to WebP', async () => {
        const user = await member('owner');
        const place = await addPlace(user);
        // Labelled wrongly: the bytes decide.
        const jpeg = new File([TEST_JPEG], 'photo', { type: 'image/svg+xml' });
        const res = await upload(user.cookie, place.id, {
            display: jpeg,
            thumbnail: jpeg,
        });
        expect(res.status).toBe(200);
        for (const size of ['display', 'thumbnail']) {
            const photo = await send(
                'GET',
                `/places/${place.id}/photo/${size}`,
                user,
            );
            expect(photo.headers.get('content-type')).toBe('image/webp');
            const bytes = await photo.arrayBuffer();
            expect(sniffType(bytes)).toBe('image/webp');
            // The VP8 frame header's 14-bit width and height.
            const view = new DataView(bytes);
            expect([
                view.getUint16(26, true) & 0x3fff,
                view.getUint16(28, true) & 0x3fff,
            ]).toEqual([32, 20]);
        }
    });

    it('refuses a JPEG that claims to be huge, before decoding it', async () => {
        const user = await member('owner');
        const place = await addPlace(user);
        const huge = TEST_JPEG.slice(0);
        const view = new DataView(huge);
        for (let at = 2; at < huge.byteLength; at += 1) {
            if (view.getUint16(at) === 0xffc0) {
                view.setUint16(at + 5, 65_000);
                break;
            }
        }
        expect(jpegSize(huge)).toEqual({ width: 32, height: 65_000 });
        const start = file([0xff, 0xd8, 0xff, 0xe0]);
        for (const display of [new File([huge], 'photo'), start]) {
            await expectError(
                await upload(user.cookie, place.id, {
                    display,
                    thumbnail: file(WEBP),
                }),
                400,
                'invalid_photo',
            );
        }
    });

    it('keeps the JPEG when it can’t be converted', async () => {
        const logged = vi.spyOn(console, 'error').mockReturnValue();
        const user = await member('owner');
        const place = await addPlace(user);
        // Its header is fine, but the tables needed to decode it are gone.
        const cut = new Uint8Array(TEST_JPEG.slice(0));
        for (let at = 2; at < cut.length - 1; at += 1) {
            // Each quantization table's marker, turned into a comment's.
            if (cut[at] === 0xff && cut[at + 1] === 0xdb) cut[at + 1] = 0xfe;
        }
        const res = await upload(user.cookie, place.id, {
            display: new File([cut], 'photo'),
            thumbnail: file(WEBP),
        });
        expect(res.status).toBe(200);
        expect(logged).toHaveBeenCalled();
        logged.mockRestore();
        const photo = await send(
            'GET',
            `/places/${place.id}/photo/display`,
            user,
        );
        expect(photo.headers.get('content-type')).toBe('image/jpeg');
        // The next photo still converts.
        const next = await upload(user.cookie, place.id, {
            display: new File([TEST_JPEG], 'photo'),
            thumbnail: file(WEBP),
        });
        expect(next.status).toBe(200);
        const good = await send(
            'GET',
            `/places/${place.id}/photo/display`,
            user,
        );
        expect(good.headers.get('content-type')).toBe('image/webp');
    });

    it('takes files up to the size limits, and none over', async () => {
        const user = await member('owner');
        const place = await addPlace(user);
        const full = {
            display: file(WEBP, PHOTO_MAX_BYTES.display),
            thumbnail: file(WEBP, PHOTO_MAX_BYTES.thumbnail),
        };
        const res = await upload(user.cookie, place.id, full);
        expect(res.status).toBe(200);
        await expectError(
            await upload(user.cookie, place.id, {
                ...full,
                thumbnail: file(WEBP, PHOTO_MAX_BYTES.thumbnail + 1),
            }),
            413,
            'payload_too_large',
        );
        await expectError(
            await upload(user.cookie, place.id, {
                display: file(WEBP, PHOTO_MAX_BYTES.display * 2),
            }),
            413,
            'payload_too_large',
        );
    });

    it('refuses anything but a WebP or JPEG, and a missing size', async () => {
        const user = await member('owner');
        const place = await addPlace(user);
        for (const files of [
            { display: file(SVG), thumbnail: file(WEBP) },
            { display: file(WEBP), thumbnail: file([], 0) },
            { display: file(WEBP) },
            {},
        ]) {
            await expectError(
                await upload(user.cookie, place.id, files),
                400,
                'invalid_photo',
            );
        }
        await expectError(
            await send('PUT', `/places/${place.id}/photo`, {
                cookie: user.cookie,
                body: { imageKey: 'photos/someone/else' },
            }),
            400,
            'invalid_photo',
        );
        const missing = await send(
            'GET',
            `/places/${place.id}/photo/display`,
            user,
        );
        await expectError(missing, 404, 'not_found');
    });

    it('replaces the old photo and deletes its files', async () => {
        const user = await member('owner');
        const place = await addPlace(user);
        const first = await uploaded(user, place.id);
        const second = await uploaded(user, place.id);
        expect(second).not.toBe(first);
        await expectGone(first);
        expect(await stored(second)).toHaveLength(2);
    });

    it('can be removed, and goes with its place', async () => {
        const user = await member('owner');
        const place = await addPlace(user);
        const removed = await uploaded(user, place.id);
        const res = await send('DELETE', `/places/${place.id}/photo`, user);
        expect(placeSchema.parse(await res.json()).imageKey).toBeNull();
        await expectGone(removed);

        const last = await uploaded(user, place.id);
        await send('DELETE', `/places/${place.id}`, user);
        await expectGone(last);
    });

    it('leaves a shared sample photo in place', async () => {
        const user = await member('owner');
        const place = await addPlace(user);
        await env.PHOTOS.put('seed/lake/display', 'sample');
        await db
            .update(places)
            .set({ imageKey: 'seed/lake' })
            .where(eq(places.id, place.id));
        const own = await uploaded(user, place.id);
        await send('DELETE', `/places/${place.id}`, user);
        await expectGone(own);
        expect(await stored('seed/lake')).toHaveLength(1);
    });

    it("refuses another user, and someone who isn't signed in", async () => {
        const owner = await member('owner');
        const other = await member('other');
        const place = await addPlace(owner);
        const imageKey = await uploaded(owner, place.id);
        const path = `/places/${place.id}/photo`;
        await expectError(
            await upload(other.cookie, place.id),
            404,
            'not_found',
        );
        for (const [method, each] of [
            ['GET', `${path}/display`],
            ['GET', `${path}/thumbnail`],
            ['DELETE', path],
        ] as const) {
            await expectError(
                await send(method, each, other),
                404,
                'not_found',
            );
            await expectError(await send(method, each), 401, 'unauthorized');
        }
        await expectError(
            await upload(undefined, place.id),
            401,
            'unauthorized',
        );
        expect(await stored(imageKey)).toHaveLength(2);
    });

    it('limits how fast one user uploads', async () => {
        const user = await signedIn();
        const place = await addPlace(user);
        const limited = {
            ...env,
            PHOTO_RATE_LIMIT: {
                limit: () => Promise.resolve({ success: false }),
            },
        };
        const res = await app.request(
            `${LOCAL}/api/places/${place.id}/photo`,
            {
                method: 'PUT',
                headers: { origin: LOCAL, cookie: user.cookie },
            },
            limited,
        );
        await expectError(res, 429, 'rate_limited');
    });

    it('goes when the account is deleted, and nobody else’s does', async () => {
        const leaving = await signedIn();
        const staying = await member('other');
        await uploaded(leaving, (await addPlace(leaving)).id);
        const kept = await uploaded(staying, (await addPlace(staying)).id);
        const res = await send('POST', '/auth/delete-user', {
            cookie: leaving.cookie,
            body: {},
        });
        expect(res.status).toBe(200);
        await expectGone(`photos/${leaving.userId}/`);
        expect(await stored(kept)).toHaveLength(2);
    });
});

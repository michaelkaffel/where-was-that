import {
    PHOTO_MAX_BYTES,
    PHOTO_PIXELS,
    type PhotoSize,
    photoSizeSchema,
    type Place,
} from '@wwt/shared';
import { type Context, Hono } from 'hono';
import { findPlace, setImageKey } from '../db/places';
import { ApiFailure, notFound } from '../http/failure';
import type { Cacheable } from '../http/hardening';
import type { SignedIn } from '../http/require-user';
import { pathId } from '../http/validate';
import { inBackground } from '../photos/background';
import {
    deletePhoto,
    type PhotoFile,
    readPhoto,
    sniffType,
    storePhoto,
} from '../photos/storage';
import { jpegSize, jpegToWebp } from '../photos/webp';

const invalidPhoto = (message: string) =>
    new ApiFailure(400, 'invalid_photo', message);

type Ctx = Context<SignedIn & Cacheable>;

const requirePlace = async (c: Ctx): Promise<Place> => {
    const id = pathId(c.req.param('placeId'));
    const place = await findPlace(c.var.db, c.var.userId, id);
    if (place === undefined) throw notFound();
    return place;
};

/**
 * A JPEG as WebP. If converting fails, the JPEG is kept as it is: every
 * browser can show one, and nobody should lose a photo over its format.
 */
const convertJpeg = async (
    bytes: ArrayBuffer,
    size: PhotoSize,
): Promise<PhotoFile> => {
    const pixels = jpegSize(bytes);
    if (
        pixels === null ||
        Math.max(pixels.width, pixels.height) > PHOTO_PIXELS[size]
    ) {
        throw invalidPhoto('Not a photo of the expected size');
    }
    try {
        return { bytes: await jpegToWebp(bytes), type: 'image/webp' };
    } catch (error) {
        console.error(error);
        return { bytes, type: 'image/jpeg' };
    }
};

/**
 * One size from the upload form, checked by its bytes, not its label, and
 * ready to store.
 */
const readFile = async (
    form: FormData | null,
    size: PhotoSize,
): Promise<PhotoFile> => {
    const file: unknown = form?.get(size);
    if (!(file instanceof File)) {
        throw invalidPhoto(`No ${size} photo`);
    }
    if (file.size > PHOTO_MAX_BYTES[size]) {
        throw new ApiFailure(413, 'payload_too_large', 'Photo too large');
    }
    const bytes = await file.arrayBuffer();
    const type = sniffType(bytes);
    if (type === null) {
        throw invalidPhoto('Use a WebP or JPEG photo');
    }
    return type === 'image/jpeg' ? convertJpeg(bytes, size) : { bytes, type };
};

/** Points the place at `imageKey` and deletes the photo it had. */
const replacePhoto = async (
    c: Ctx,
    place: Place,
    imageKey: string | null,
): Promise<Place> => {
    const { db, userId } = c.var;
    await setImageKey(db, userId, place.id, imageKey);
    const updated = await findPlace(db, userId, place.id);
    if (updated === undefined) {
        // Deleted while the photo was on its way.
        inBackground(deletePhoto(c.env.PHOTOS, userId, imageKey));
        throw notFound();
    }
    inBackground(deletePhoto(c.env.PHOTOS, userId, place.imageKey));
    return updated;
};

/**
 * /api/places/:placeId/photo, mounted by the places routes, behind their
 * requireUser: a place's one photo (DESIGN.md, Image optimization).
 */
const photo = new Hono<SignedIn & Cacheable>()
    /** Adds or replaces it: a form with a `display` and a `thumbnail` file. */
    .put('/', async (c) => {
        const { success } = await c.env.PHOTO_RATE_LIMIT.limit({
            key: c.var.userId,
        });
        if (!success) {
            throw new ApiFailure(
                429,
                'rate_limited',
                'Too many photos at once. Try again in a minute.',
            );
        }
        const place = await requirePlace(c);
        const form = await c.req.raw.formData().catch(() => null);
        const files = {
            display: await readFile(form, 'display'),
            thumbnail: await readFile(form, 'thumbnail'),
        };
        const imageKey = await storePhoto(c.env.PHOTOS, c.var.userId, files);
        return c.json<Place>(await replacePhoto(c, place, imageKey));
    })
    .delete('/', async (c) =>
        c.json<Place>(await replacePhoto(c, await requirePlace(c), null)),
    )
    /**
     * The web app adds the image key as `?v=`, so a replaced photo has a new
     * address and each can be kept for good by the viewer's own browser.
     */
    .get('/:size', async (c) => {
        const size = photoSizeSchema.safeParse(c.req.param('size'));
        if (!size.success) throw notFound();
        const { imageKey } = await requirePlace(c);
        if (imageKey === null) throw notFound();
        const object = await readPhoto(c.env.PHOTOS, imageKey, size.data);
        if (object === null) throw notFound();
        c.set('cacheControl', 'private, max-age=31536000, immutable');
        return new Response(object.body, {
            headers: {
                'Content-Type':
                    object.httpMetadata?.contentType ??
                    'application/octet-stream',
                'Content-Length': String(object.size),
                // Not for the next person to sign in on this browser.
                Vary: 'Cookie',
            },
        });
    });

export default photo;

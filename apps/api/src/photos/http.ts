import type { PhotoType } from '@wwt/shared';
import type { Context } from 'hono';
import { ApiFailure, notFound } from '../http/failure';
import type { Cacheable } from '../http/hardening';
import type { SignedIn } from '../http/require-user';
import { sniffType } from './storage';
import { jpegSize, jpegToWebp } from './webp';

// Taking in and serving images, the same for place photos and avatars
// (DESIGN.md, Image optimization).

type Ctx = Context<SignedIn & Cacheable>;

/** The most one image may be: its file size, and its longest side. */
export type ImageLimits = { maxBytes: number; maxPixels: number };

export type ImageFile = { bytes: ArrayBuffer; type: PhotoType };

const invalidPhoto = (message: string) =>
    new ApiFailure(400, 'invalid_photo', message);

/** Counts an upload against the user's allowance, or refuses it. */
export const limitUploads = async (c: Ctx): Promise<void> => {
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
};

/** The upload's form, or null when the body isn't one. */
export const readForm = (c: Ctx): Promise<FormData | null> =>
    c.req.raw.formData().catch(() => null);

/**
 * A JPEG as WebP. If converting fails, the JPEG is kept as it is: every
 * browser can show one, and nobody should lose a photo over its format.
 */
const convertJpeg = async (
    bytes: ArrayBuffer,
    maxPixels: number,
): Promise<ImageFile> => {
    const pixels = jpegSize(bytes);
    if (pixels === null || Math.max(pixels.width, pixels.height) > maxPixels) {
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
 * One image from the upload form, checked by its bytes, not its label, and
 * ready to store.
 */
export const readImage = async (
    form: FormData | null,
    name: string,
    { maxBytes, maxPixels }: ImageLimits,
): Promise<ImageFile> => {
    const file: unknown = form?.get(name);
    if (!(file instanceof File)) throw invalidPhoto(`No ${name} photo`);
    if (file.size > maxBytes) {
        throw new ApiFailure(413, 'payload_too_large', 'Photo too large');
    }
    const bytes = await file.arrayBuffer();
    const type = sniffType(bytes);
    if (type === null) throw invalidPhoto('Use a WebP or JPEG photo');
    return type === 'image/jpeg'
        ? convertJpeg(bytes, maxPixels)
        : { bytes, type };
};

/**
 * Serves a stored image to the person asking, who must already have been
 * allowed to see it. The web app adds the image's key as `?v=`, so a new
 * image has a new address, and the viewer's own browser can keep each for
 * good.
 */
export const serveImage = (c: Ctx, object: R2ObjectBody | null): Response => {
    if (object === null) throw notFound();
    c.set('cacheControl', 'private, max-age=31536000, immutable');
    return new Response(object.body, {
        headers: {
            'Content-Type':
                object.httpMetadata?.contentType ?? 'application/octet-stream',
            'Content-Length': String(object.size),
            // Not for the next person to sign in on this browser.
            Vary: 'Cookie',
        },
    });
};

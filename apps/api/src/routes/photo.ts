import {
    PHOTO_MAX_BYTES,
    PHOTO_PIXELS,
    type PhotoSize,
    photoSizeSchema,
    type Place,
} from '@wwt/shared';
import { type Context, Hono } from 'hono';
import { findPlace, setImageKey } from '../db/places';
import { notFound } from '../http/failure';
import type { Cacheable } from '../http/hardening';
import type { SignedIn } from '../http/require-user';
import { pathId } from '../http/validate';
import { inBackground } from '../photos/background';
import { limitUploads, readForm, readImage, serveImage } from '../photos/http';
import { deletePhoto, readPhoto, storePhoto } from '../photos/storage';

type Ctx = Context<SignedIn & Cacheable>;

const requirePlace = async (c: Ctx): Promise<Place> => {
    const id = pathId(c.req.param('placeId'));
    const place = await findPlace(c.var.db, c.var.userId, id);
    if (place === undefined) throw notFound();
    return place;
};

const readSize = (form: FormData | null, size: PhotoSize) =>
    readImage(form, size, {
        maxBytes: PHOTO_MAX_BYTES[size],
        maxPixels: PHOTO_PIXELS[size],
    });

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
        await limitUploads(c);
        const place = await requirePlace(c);
        const form = await readForm(c);
        const files = {
            display: await readSize(form, 'display'),
            thumbnail: await readSize(form, 'thumbnail'),
        };
        const imageKey = await storePhoto(c.env.PHOTOS, c.var.userId, files);
        return c.json<Place>(await replacePhoto(c, place, imageKey));
    })
    .delete('/', async (c) =>
        c.json<Place>(await replacePhoto(c, await requirePlace(c), null)),
    )
    .get('/:size', async (c) => {
        const size = photoSizeSchema.safeParse(c.req.param('size'));
        if (!size.success) throw notFound();
        const { imageKey } = await requirePlace(c);
        if (imageKey === null) throw notFound();
        return serveImage(
            c,
            await readPhoto(c.env.PHOTOS, imageKey, size.data),
        );
    });

export default photo;

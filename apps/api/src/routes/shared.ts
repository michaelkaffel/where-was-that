import {
    type CopySharedPlace,
    copySharedPlaceSchema,
    photoSizeSchema,
    type Place,
    setFavoriteSchema,
    type SharedPlaceList,
} from '@wwt/shared';
import { type Context, Hono } from 'hono';
import { isForeignKeyViolation, isUniqueViolation } from '../db/errors';
import { findPlace, insertPlace, setFavorite } from '../db/places';
import { findShared, listShared, removeShared } from '../db/shares';
import { idTaken, notFound } from '../http/failure';
import type { Cacheable } from '../http/hardening';
import { categoryNotFound, requireOwnCategory } from '../http/own-category';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseBody, pathId } from '../http/validate';
import { inBackground } from '../photos/background';
import { limitUploads, serveImage } from '../photos/http';
import { copyPhoto, deletePhoto, readPhoto } from '../photos/storage';
import { requireCanAdd } from '../plans/require-can-add';

/** Copies the place, or finds the copy an earlier try made. */
const saveCopy = async (
    c: Context<SignedIn & Cacheable>,
    placeId: string,
    { id, categoryId }: CopySharedPlace,
): Promise<{ place: Place; isNew: boolean }> => {
    const { db, userId } = c.var;
    const saved = await findPlace(db, userId, id);
    if (saved !== undefined) return { place: saved, isNew: false };

    const original = await findShared(db, userId, placeId);
    if (original === undefined) throw notFound();
    await requireCanAdd(db, userId, 'places');
    await requireOwnCategory(db, userId, categoryId);
    let imageKey: string | null = null;
    if (original.imageKey !== null) {
        await limitUploads(c);
        imageKey = await copyPhoto(c.env.PHOTOS, userId, original.imageKey);
    }
    try {
        await insertPlace(db, userId, {
            ...original,
            id,
            categoryId,
            imageKey,
            addressText: null,
            copiedFromPlaceId: placeId,
            capturedAt: new Date().toISOString(),
        });
    } catch (error) {
        inBackground(deletePhoto(c.env.PHOTOS, userId, imageKey));
        // The category, or the original, was deleted since it was checked.
        if (isForeignKeyViolation(error)) {
            throw (await findShared(db, userId, placeId)) === undefined
                ? notFound()
                : categoryNotFound();
        }
        if (!isUniqueViolation(error)) throw error;
        // The same request sent twice at once, or another user's id.
        const twin = await findPlace(db, userId, id);
        if (twin === undefined) throw idTaken();
        return { place: twin, isNew: false };
    }
    const place = await findPlace(db, userId, id);
    if (place === undefined) throw notFound();
    return { place, isNew: true };
};

/**
 * /api/shared: places friends have shared with the signed-in user, to look at
 * star and copy, never to change (DESIGN.md, Friends and sharing).
 */
const shared = new Hono<SignedIn & Cacheable>()
    .use(requireUser())
    .get('/', async (c) =>
        c.json<SharedPlaceList>({
            places: await listShared(c.var.db, c.var.userId),
        }),
    )
    .get('/:placeId/photo/:size', async (c) => {
        const size = photoSizeSchema.safeParse(c.req.param('size'));
        if (!size.success) throw notFound();
        const place = await findShared(
            c.var.db,
            c.var.userId,
            pathId(c.req.param('placeId')),
        );
        if (place === undefined || place.imageKey === null) throw notFound();
        return serveImage(
            c,
            await readPhoto(c.env.PHOTOS, place.imageKey, size.data),
        );
    })
    /** The viewer's own star; the owner never sees it. */
    .put('/:placeId/favorite', async (c) => {
        const { db, userId } = c.var;
        const placeId = pathId(c.req.param('placeId'));
        const { isFavorite } = await parseBody(c, setFavoriteSchema);
        if ((await findShared(db, userId, placeId)) === undefined) {
            throw notFound();
        }
        await setFavorite(db, userId, placeId, isFavorite);
        return c.body(null, 204);
    })
    /** The user no longer wants it; the owner can share it again. */
    .delete('/:placeId', async (c) => {
        const placeId = pathId(c.req.param('placeId'));
        if (!(await removeShared(c.var.db, c.var.userId, placeId))) {
            throw notFound();
        }
        return c.body(null, 204);
    })
    /** Saves it as a place of the user's own, with its own photo. */
    .post('/:placeId/copy', async (c) => {
        const { db, userId } = c.var;
        const placeId = pathId(c.req.param('placeId'));
        const input = await parseBody(c, copySharedPlaceSchema);
        const { place, isNew } = await saveCopy(c, placeId, input);
        // After the copy is safe, and on a retry too, in case the first try
        // got no further.
        if (input.removeShared) await removeShared(db, userId, placeId);
        return c.json<Place>(place, isNew ? 201 : 200);
    });

export default shared;

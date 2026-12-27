import {
    photoSizeSchema,
    setFavoriteSchema,
    type SharedPlaceList,
} from '@wwt/shared';
import { Hono } from 'hono';
import { setFavorite } from '../db/places';
import { findShared, listShared } from '../db/shares';
import { notFound } from '../http/failure';
import type { Cacheable } from '../http/hardening';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseBody, pathId } from '../http/validate';
import { serveImage } from '../photos/http';
import { readPhoto } from '../photos/storage';

/**
 * /api/shared: places friends have shared with the signed-in user, to look at
 * and star, never to change (DESIGN.md, Friends and sharing).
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
    });

export default shared;

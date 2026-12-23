import {
    createPlaceSchema,
    type Place,
    type PlaceList,
    setFavoriteSchema,
    updatePlaceSchema,
} from '@wwt/shared';
import { Hono } from 'hono';
import type { Db } from '../db';
import { findCategory } from '../db/categories';
import { isForeignKeyViolation, isUniqueViolation } from '../db/errors';
import {
    deletePlace,
    findPlace,
    insertPlace,
    listPlaces,
    setFavorite,
    updatePlace,
} from '../db/places';
import { ApiFailure, idTaken, notFound } from '../http/failure';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseBody, pathId } from '../http/validate';
import { requireCanAdd } from '../plans/require-can-add';
import notes from './notes';

const categoryNotFound = () =>
    new ApiFailure(404, 'category_not_found', 'That category no longer exists');

/**
 * A place goes only in one of the user's own categories. The foreign key
 * alone would accept anyone's.
 */
const requireOwnCategory = async (db: Db, userId: string, id: string) => {
    if ((await findCategory(db, userId, id)) === undefined) {
        throw categoryNotFound();
    }
};

/**
 * Photos come with the presigned upload, which is what will prove that a key
 * is the user's own. Until then a key from the browser can't be trusted.
 */
const refusePhoto = (imageKey: string | null | undefined) => {
    if (typeof imageKey === 'string') {
        throw new ApiFailure(
            400,
            'invalid_request',
            'Photos can’t be added yet',
        );
    }
};

const requirePlace = async (
    db: Db,
    userId: string,
    id: string,
): Promise<Place> => {
    const place = await findPlace(db, userId, id);
    if (place === undefined) throw notFound();
    return place;
};

/** /api/places: the signed-in user's own (DESIGN.md, Places and notes). */
const places = new Hono<SignedIn>()
    .use(requireUser())
    .route('/:placeId/notes', notes)
    .get('/', async (c) =>
        c.json<PlaceList>({
            places: await listPlaces(c.var.db, c.var.userId),
        }),
    )
    .post('/', async (c) => {
        const { db, userId } = c.var;
        const input = await parseBody(c, createPlaceSchema);
        refusePhoto(input.imageKey);

        // A retried sync sends the same id: answer with what was saved the
        // first time, before the limit, which that place may have reached.
        const saved = await findPlace(db, userId, input.id);
        if (saved !== undefined) return c.json<Place>(saved);

        await requireCanAdd(db, userId, 'places');
        await requireOwnCategory(db, userId, input.categoryId);
        try {
            await insertPlace(db, userId, input);
        } catch (error) {
            // The category was deleted since it was checked.
            if (isForeignKeyViolation(error)) throw categoryNotFound();
            if (!isUniqueViolation(error)) throw error;
            // The same sync sent twice at once, or another user's id.
            const twin = await findPlace(db, userId, input.id);
            if (twin === undefined) throw idTaken();
            return c.json<Place>(twin);
        }
        return c.json<Place>(await requirePlace(db, userId, input.id), 201);
    })
    .get('/:id', async (c) =>
        c.json<Place>(
            await requirePlace(
                c.var.db,
                c.var.userId,
                pathId(c.req.param('id')),
            ),
        ),
    )
    .patch('/:id', async (c) => {
        const { db, userId } = c.var;
        const id = pathId(c.req.param('id'));
        const changes = await parseBody(c, updatePlaceSchema);
        refusePhoto(changes.imageKey);
        await requirePlace(db, userId, id);
        if (changes.categoryId !== undefined) {
            await requireOwnCategory(db, userId, changes.categoryId);
        }
        try {
            await updatePlace(db, userId, id, changes);
        } catch (error) {
            if (isForeignKeyViolation(error)) throw categoryNotFound();
            throw error;
        }
        return c.json<Place>(await requirePlace(db, userId, id));
    })
    .delete('/:id', async (c) => {
        const id = pathId(c.req.param('id'));
        if (!(await deletePlace(c.var.db, c.var.userId, id))) throw notFound();
        return c.body(null, 204);
    })
    .put('/:id/favorite', async (c) => {
        const { db, userId } = c.var;
        const id = pathId(c.req.param('id'));
        const { isFavorite } = await parseBody(c, setFavoriteSchema);
        await requirePlace(db, userId, id);
        await setFavorite(db, userId, id, isFavorite);
        return c.body(null, 204);
    });

export default places;

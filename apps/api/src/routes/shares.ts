import { type PlaceShareList, setPlaceSharesSchema } from '@wwt/shared';
import { Hono } from 'hono';
import { findPlace } from '../db/places';
import { listShares, setShares } from '../db/shares';
import { ApiFailure, notFound } from '../http/failure';
import type { SignedIn } from '../http/require-user';
import { parseBody, pathId } from '../http/validate';

/**
 * /api/places/:placeId/shares, mounted by the places routes, behind their
 * requireUser: who the owner shares a place with (DESIGN.md, Friends and
 * sharing).
 */
const shares = new Hono<SignedIn>()
    // Every route here is about a place of the user's own.
    .use(async (c, next) => {
        const placeId = pathId(c.req.param('placeId'));
        const place = await findPlace(c.var.db, c.var.userId, placeId);
        if (place === undefined) throw notFound();
        return next();
    })
    .get('/', async (c) =>
        c.json<PlaceShareList>({
            shares: await listShares(c.var.db, pathId(c.req.param('placeId'))),
        }),
    )
    .put('/', async (c) => {
        const { db, userId } = c.var;
        const placeId = pathId(c.req.param('placeId'));
        const body = await parseBody(c, setPlaceSharesSchema);
        if (!(await setShares(db, userId, placeId, body.shares))) {
            throw new ApiFailure(
                409,
                'not_friends',
                'You can only share with friends',
            );
        }
        return c.json<PlaceShareList>({
            shares: await listShares(db, placeId),
        });
    });

export default shares;

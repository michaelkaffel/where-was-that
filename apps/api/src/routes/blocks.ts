import type { BlockList } from '@wwt/shared';
import { Hono } from 'hono';
import {
    block,
    findFriendship,
    hasRequested,
    listBlocked,
    unblock,
} from '../db/friends';
import { notFound } from '../http/failure';
import { requireUser, type SignedIn } from '../http/require-user';
import { pathId } from '../http/validate';

/** /api/blocks: the people the signed-in user has blocked. */
const blocks = new Hono<SignedIn>()
    .use(requireUser())
    .get('/', async (c) =>
        c.json<BlockList>({
            blocked: await listBlocked(c.var.db, c.var.userId),
        }),
    )
    /** A friend, or someone who sent a request: nobody else's id is known. */
    .post('/:userId', async (c) => {
        const { db, userId } = c.var;
        const otherId = pathId(c.req.param('userId'));
        const friendship = await findFriendship(db, userId, otherId);
        const known =
            friendship === undefined
                ? await hasRequested(db, otherId, userId)
                : friendship.status === 'accepted' ||
                  friendship.requestedBy === userId;
        // Including when they blocked first: the answer mustn't say so.
        if (!known) throw notFound();
        await block(db, userId, otherId);
        return c.body(null, 204);
    })
    .delete('/:userId', async (c) => {
        const otherId = pathId(c.req.param('userId'));
        if (!(await unblock(c.var.db, c.var.userId, otherId))) {
            throw notFound();
        }
        return c.body(null, 204);
    });

export default blocks;

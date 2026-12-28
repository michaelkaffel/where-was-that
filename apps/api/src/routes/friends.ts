import {
    FRIEND_REQUESTS_PER_DAY,
    type FriendList,
    type FriendRequests,
    type SendFriendRequestResult,
    sendFriendRequestSchema,
} from '@wwt/shared';
import { Hono } from 'hono';
import type { Db } from '../db';
import { isDemo } from '../db/demo';
import { isUniqueViolation } from '../db/errors';
import {
    acceptRequest,
    cancelRequest,
    countSentToday,
    declineRequest,
    findByUsernameOrEmail,
    findFriendship,
    insertRequest,
    isOwnName,
    listFriends,
    listIncoming,
    listSent,
    unfriend,
} from '../db/friends';
import { ApiFailure, notFound } from '../http/failure';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseBody, pathId } from '../http/validate';

/**
 * Who a request reaches, or `accepted` when the two are friends now, since
 * the other had already asked. Only a username gets an answer that depends on
 * who has it, and only about someone the sender already deals with. With an
 * email, saying so would tell whose it is, so it's sent like any other.
 */
const resolve = async (
    db: Db,
    userId: string,
    to: string,
): Promise<{ recipientId: string | null } | 'accepted'> => {
    // A demo's requests reach nobody, and it isn't told who exists.
    if (await isDemo(db, userId)) return { recipientId: null };
    const found = await findByUsernameOrEmail(db, userId, to);
    if (found === undefined) return { recipientId: null };
    const friendship = await findFriendship(db, userId, found);
    const byUsername = !to.includes('@');
    if (friendship === undefined) {
        return byUsername && (await acceptRequest(db, userId, found))
            ? 'accepted'
            : { recipientId: found };
    }
    if (byUsername && friendship.status === 'accepted') {
        throw new ApiFailure(
            409,
            'already_friends',
            "You're already friends with them",
        );
    }
    if (byUsername && friendship.requestedBy === userId) {
        throw new ApiFailure(
            409,
            'blocked_by_you',
            'You blocked them. Unblock them first',
        );
    }
    // Blocked by them, or an email's owner is a friend: it reaches nobody.
    return { recipientId: null };
};

/** /api/friends: friends and requests (DESIGN.md, Friends and sharing). */
const friends = new Hono<SignedIn>()
    .use(requireUser())
    .get('/', async (c) =>
        c.json<FriendList>({
            friends: await listFriends(c.var.db, c.var.userId),
        }),
    )
    .get('/requests', async (c) => {
        const { db, userId } = c.var;
        const [incoming, outgoing] = await Promise.all([
            listIncoming(db, userId),
            listSent(db, userId),
        ]);
        return c.json<FriendRequests>({ incoming, outgoing });
    })
    .post('/requests', async (c) => {
        const { db, userId } = c.var;
        const { to } = await parseBody(c, sendFriendRequestSchema);
        if (await isOwnName(db, userId, to)) {
            throw new ApiFailure(400, 'friend_is_you', 'That’s you');
        }
        if ((await countSentToday(db, userId)) >= FRIEND_REQUESTS_PER_DAY) {
            throw new ApiFailure(
                429,
                'friend_request_limit',
                `You can send ${FRIEND_REQUESTS_PER_DAY} requests a day`,
            );
        }
        const resolved = await resolve(db, userId, to);
        if (resolved === 'accepted') {
            return c.json<SendFriendRequestResult>({ status: 'accepted' }, 201);
        }
        try {
            await insertRequest(db, userId, to, resolved.recipientId);
        } catch (error) {
            if (!isUniqueViolation(error)) throw error;
            throw new ApiFailure(
                409,
                'request_pending',
                "You've already sent them a request",
            );
        }
        return c.json<SendFriendRequestResult>({ status: 'sent' }, 201);
    })
    .post('/requests/:userId/accept', async (c) => {
        const senderId = pathId(c.req.param('userId'));
        if (!(await acceptRequest(c.var.db, c.var.userId, senderId))) {
            throw notFound();
        }
        return c.body(null, 204);
    })
    .post('/requests/:userId/decline', async (c) => {
        const senderId = pathId(c.req.param('userId'));
        if (!(await declineRequest(c.var.db, c.var.userId, senderId))) {
            throw notFound();
        }
        return c.body(null, 204);
    })
    .delete('/requests/:id', async (c) => {
        const id = pathId(c.req.param('id'));
        if (!(await cancelRequest(c.var.db, c.var.userId, id))) {
            throw notFound();
        }
        return c.body(null, 204);
    })
    .delete('/:userId', async (c) => {
        const friendId = pathId(c.req.param('userId'));
        if (!(await unfriend(c.var.db, c.var.userId, friendId))) {
            throw notFound();
        }
        return c.body(null, 204);
    });

export default friends;

import {
    type AcceptInviteResult,
    type Invite,
    type InviteDetails,
    INVITES_PER_DAY,
    type UserSummary,
    inviteTokenBodySchema,
} from '@wwt/shared';
import { Hono } from 'hono';
import { createDb, type Db } from '../db';
import { findFriendship } from '../db/friends';
import {
    acceptInvite,
    countInvitesToday,
    createInvite,
    findInviter,
} from '../db/invites';
import { ApiFailure } from '../http/failure';
import { refuseDemo } from '../http/refuse-demo';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseBody } from '../http/validate';
import { avatarDataUrl } from '../photos/storage';

/** The same for a link that's used, expired, deleted or made up. */
const inviteGone = () =>
    new ApiFailure(404, 'invite_gone', 'This invite link no longer works');

const inviterOf = async (db: Db, token: string): Promise<UserSummary> => {
    const inviter = await findInviter(db, token);
    if (inviter === undefined) throw inviteGone();
    return inviter;
};

/** /api/invites: personal links (DESIGN.md, Friends and sharing). */
const invites = new Hono<SignedIn>()
    /** Who a link is from: for whoever holds it, signed in or not. */
    .post('/look', async (c) => {
        const { token } = await parseBody(c, inviteTokenBodySchema);
        const inviter = await inviterOf(createDb(c.env.DB), token);
        return c.json<InviteDetails>({
            inviter,
            photo: await avatarDataUrl(c.env.PHOTOS, inviter.avatarKey),
        });
    })
    .use(requireUser())
    .post('/', async (c) => {
        const { db, userId } = c.var;
        await refuseDemo(db, userId);
        if ((await countInvitesToday(db, userId)) >= INVITES_PER_DAY) {
            throw new ApiFailure(
                429,
                'invite_limit',
                `You can make ${INVITES_PER_DAY} invite links a day`,
            );
        }
        return c.json<Invite>(await createInvite(db, userId), 201);
    })
    /** Both agreed: one by sending the link, the other by this. */
    .post('/accept', async (c) => {
        const { db, userId } = c.var;
        await refuseDemo(db, userId);
        const { token } = await parseBody(c, inviteTokenBodySchema);
        const inviter = await inviterOf(db, token);
        if (inviter.id === userId) {
            throw new ApiFailure(
                400,
                'invite_is_yours',
                "That's your own link",
            );
        }
        const friendship = await findFriendship(db, userId, inviter.id);
        if (friendship?.status === 'accepted') {
            return c.json<AcceptInviteResult>({ status: 'already_friends' });
        }
        if (friendship?.requestedBy === userId) {
            throw new ApiFailure(
                409,
                'blocked_by_you',
                'You blocked them. Unblock them first',
            );
        }
        // Blocked by them: the answer mustn't say so.
        if (friendship !== undefined) throw inviteGone();
        if (!(await acceptInvite(db, userId, inviter.id, token))) {
            throw inviteGone();
        }
        return c.json<AcceptInviteResult>({ status: 'accepted' });
    });

export default invites;

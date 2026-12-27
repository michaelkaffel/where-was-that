import {
    type AvatarChange,
    AVATAR_MAX_BYTES,
    AVATAR_PIXELS,
} from '@wwt/shared';
import { type Context, Hono } from 'hono';
import { mayRecognize } from '../db/friends';
import { findAvatarKey, setAvatarKey } from '../db/users';
import { notFound } from '../http/failure';
import type { Cacheable } from '../http/hardening';
import { requireUser, type SignedIn } from '../http/require-user';
import { pathId } from '../http/validate';
import { inBackground } from '../photos/background';
import { limitUploads, readForm, readImage, serveImage } from '../photos/http';
import { deleteAvatar, readStored, storeAvatar } from '../photos/storage';

type Ctx = Context<SignedIn & Cacheable>;

/** Points the signed-in user at `avatarKey` and deletes the photo they had. */
const replaceAvatar = async (
    c: Ctx,
    avatarKey: string | null,
): Promise<AvatarChange> => {
    const { db, userId } = c.var;
    const old = await findAvatarKey(db, userId);
    if (!(await setAvatarKey(db, userId, avatarKey))) {
        // The account was deleted while the photo was on its way.
        inBackground(deleteAvatar(c.env.PHOTOS, userId, avatarKey));
        throw notFound();
    }
    inBackground(deleteAvatar(c.env.PHOTOS, userId, old ?? null));
    return { avatarKey };
};

/** /api/users: avatars (DESIGN.md, Account settings). */
const users = new Hono<SignedIn & Cacheable>()
    .use(requireUser())
    /** Adds or replaces your own: a form with one `avatar` file. */
    .put('/me/avatar', async (c) => {
        await limitUploads(c);
        const file = await readImage(await readForm(c), 'avatar', {
            maxBytes: AVATAR_MAX_BYTES,
            maxPixels: AVATAR_PIXELS,
        });
        const avatarKey = await storeAvatar(c.env.PHOTOS, c.var.userId, file);
        return c.json<AvatarChange>(await replaceAvatar(c, avatarKey));
    })
    .delete('/me/avatar', async (c) =>
        c.json<AvatarChange>(await replaceAvatar(c, null)),
    )
    .get('/:id/avatar', async (c) => {
        const id = pathId(c.req.param('id'));
        // Your own, a friend's, or someone's who is asking to be one.
        const { db, userId } = c.var;
        if (id !== userId && !(await mayRecognize(db, userId, id))) {
            throw notFound();
        }
        const avatarKey = await findAvatarKey(db, id);
        if (typeof avatarKey !== 'string') throw notFound();
        return serveImage(c, await readStored(c.env, avatarKey));
    });

export default users;

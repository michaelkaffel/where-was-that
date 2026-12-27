import {
    type AdminUserPage,
    adminUsersQuerySchema,
    setPlanSchema,
} from '@wwt/shared';
import { Hono } from 'hono';
import { getAuth } from '../auth';
import { deleteUser, findEmail, listUsers, setPlan } from '../db/admin';
import { ApiFailure, notFound } from '../http/failure';
import { accountKey, limitByKey } from '../http/rate-limit';
import { requireAdmin } from '../http/require-admin';
import { requireRecentSignIn } from '../http/require-recent-sign-in';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseBody, parseQuery, pathId } from '../http/validate';
import { inBackground } from '../photos/background';
import { deleteUserPhotos } from '../photos/storage';

/** The web app's page, as its own "Forgot password?" names it. */
const RESET_PASSWORD_PATH = '/reset-password';

/** Kept in Workers Logs: who did what to whom, by id only. */
const record = (action: string, adminId: string, userId: string) =>
    console.log('AdminAction', { action, adminId, userId });

/** /api/admin: accounts, for admins only (DESIGN.md, Admin panel). */
const admin = new Hono<SignedIn>()
    .use(requireUser(), requireAdmin())
    .get('/users', async (c) => {
        const query = parseQuery(c, adminUsersQuerySchema);
        return c.json<AdminUserPage>(await listUsers(c.var.db, query));
    })
    .put('/users/:id/plan', async (c) => {
        const id = pathId(c.req.param('id'));
        const { plan } = await parseBody(c, setPlanSchema);
        if (!(await setPlan(c.var.db, id, plan))) throw notFound();
        record(`set plan to ${plan}`, c.var.userId, id);
        return c.body(null, 204);
    })
    /** The email "Forgot password?" sends; the admin never sees the link. */
    .post('/users/:id/password-reset', async (c) => {
        const id = pathId(c.req.param('id'));
        const email = await findEmail(c.var.db, id);
        if (email === undefined) throw notFound();
        // Counted with the ones they ask for themselves.
        await limitByKey(c, c.env.ACCOUNT_RATE_LIMIT, accountKey(email));
        const auth = getAuth(c.env, new URL(c.req.url).origin);
        await auth.api.requestPasswordReset({
            body: { email, redirectTo: RESET_PASSWORD_PATH },
        });
        record('send password reset', c.var.userId, id);
        return c.body(null, 204);
    })
    .delete('/users/:id', requireRecentSignIn(), async (c) => {
        const id = pathId(c.req.param('id'));
        const result = await deleteUser(c.var.db, id);
        if (result === 'not_found') throw notFound();
        if (result === 'admin') {
            throw new ApiFailure(
                403,
                'user_is_admin',
                "An admin's account can't be deleted here",
            );
        }
        record('delete', c.var.userId, id);
        // Their rows are gone; their files aren't yet.
        inBackground(deleteUserPhotos(c.env.PHOTOS, id));
        return c.body(null, 204);
    });

export default admin;

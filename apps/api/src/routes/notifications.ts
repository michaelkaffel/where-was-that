import {
    markNotificationsReadSchema,
    type NotificationPage,
    pageQuerySchema,
} from '@wwt/shared';
import { Hono } from 'hono';
import { listNotifications, markRead } from '../db/notifications';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseBody, parseQuery } from '../http/validate';

/** /api/notifications: the signed-in user's own (DESIGN.md, Friends and sharing). */
const notifications = new Hono<SignedIn>()
    .use(requireUser())
    .get('/', async (c) => {
        const query = parseQuery(c, pageQuerySchema);
        return c.json<NotificationPage>(
            await listNotifications(c.var.db, c.var.userId, query),
        );
    })
    .post('/read', async (c) => {
        const { ids } = await parseBody(c, markNotificationsReadSchema);
        await markRead(c.var.db, c.var.userId, ids);
        return c.body(null, 204);
    });

export default notifications;

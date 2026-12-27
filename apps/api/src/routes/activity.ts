import { type ActivityPage, activityQuerySchema } from '@wwt/shared';
import { Hono } from 'hono';
import { listActivity } from '../db/activity';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseQuery } from '../http/validate';

/** /api/activity: the signed-in user's feed (DESIGN.md, Dashboard). */
const activity = new Hono<SignedIn>().use(requireUser()).get('/', async (c) => {
    const query = parseQuery(c, activityQuerySchema);
    return c.json<ActivityPage>(
        await listActivity(c.var.db, c.var.userId, query),
    );
});

export default activity;

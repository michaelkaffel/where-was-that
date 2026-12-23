import { canAdd, type LimitedResource } from '@wwt/shared';
import { and, count, eq } from 'drizzle-orm';
import type { Db } from '../db';
import { categories, places, users } from '../db/schema';
import { ApiFailure } from '../http/failure';

const countOwned = async (
    db: Db,
    userId: string,
    resource: LimitedResource,
): Promise<number> => {
    const [row] =
        resource === 'places'
            ? await db
                  .select({ total: count() })
                  .from(places)
                  .where(eq(places.ownerId, userId))
            : await db
                  .select({ total: count() })
                  .from(categories)
                  .where(
                      and(
                          eq(categories.ownerId, userId),
                          eq(categories.isDefault, false),
                      ),
                  );
    return row?.total ?? 0;
};

/**
 * The one plan-limit check: every route that adds a place or a category calls
 * it first (DESIGN.md, Plans and payments). The plan is read from the database
 * now, never from the session. Throws 403 `plan_limit` at the limit.
 */
export const requireCanAdd = async (
    db: Db,
    userId: string,
    resource: LimitedResource,
): Promise<void> => {
    const [user] = await db
        .select({ plan: users.plan })
        .from(users)
        .where(eq(users.id, userId));
    // Deleted since the session was read.
    if (user === undefined) {
        throw new ApiFailure(401, 'unauthorized', 'Sign in first');
    }
    if (!canAdd(user.plan, resource, await countOwned(db, userId, resource))) {
        throw new ApiFailure(
            403,
            'plan_limit',
            resource === 'places'
                ? "You've reached your plan's limit for places"
                : "You've reached your plan's limit for custom categories",
        );
    }
};

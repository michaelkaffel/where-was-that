import {
    type AdminUserPage,
    type AdminUsersQuery,
    type Plan,
} from '@wwt/shared';
import { and, count, desc, eq, lt, or } from 'drizzle-orm';
import type { Db } from '.';
import { places, users } from './schema';
import { containsText } from './search';

// What an admin can see and do (DESIGN.md, Admin panel). System accounts are
// left out of all of it.

export const isAdmin = async (db: Db, userId: string): Promise<boolean> => {
    const [user] = await db
        .select({ isAdmin: users.isAdmin })
        .from(users)
        .where(eq(users.id, userId));
    return user?.isAdmin === true;
};

/** A page of accounts, the latest to join first. */
export const listUsers = async (
    db: Db,
    { q, before, limit }: AdminUsersQuery,
): Promise<AdminUserPage> => {
    const rows = await db
        .select({
            id: users.id,
            username: users.username,
            displayName: users.displayName,
            email: users.email,
            emailVerified: users.emailVerified,
            plan: users.plan,
            isAdmin: users.isAdmin,
            placeCount: count(places.id),
            createdAt: users.createdAt,
        })
        .from(users)
        .leftJoin(places, eq(places.ownerId, users.id))
        .where(
            and(
                eq(users.isSystem, false),
                // Ids sort by when they were made.
                before === undefined ? undefined : lt(users.id, before),
                q === undefined || q === ''
                    ? undefined
                    : or(
                          containsText(users.displayName, q),
                          containsText(users.username, q),
                          containsText(users.email, q),
                      ),
            ),
        )
        .groupBy(users.id)
        .orderBy(desc(users.id))
        // One more, to know whether there's another page.
        .limit(limit + 1);
    const items = rows.slice(0, limit);
    return {
        items,
        nextCursor: rows.length > limit ? (items.at(-1)?.id ?? null) : null,
    };
};

/** Where to write to them; undefined without such a user. */
export const findEmail = async (
    db: Db,
    userId: string,
): Promise<string | undefined> => {
    const [user] = await db
        .select({ email: users.email })
        .from(users)
        .where(and(eq(users.id, userId), eq(users.isSystem, false)));
    return user?.email;
};

/** Returns whether there was such a user. */
export const setPlan = async (
    db: Db,
    userId: string,
    plan: Plan,
): Promise<boolean> => {
    const updated = await db
        .update(users)
        .set({ plan, updatedAt: new Date().toISOString() })
        .where(and(eq(users.id, userId), eq(users.isSystem, false)))
        .returning({ id: users.id });
    return updated.length > 0;
};

/**
 * Deletes an account, and through the tables' cascades everything it owns.
 * Never an admin's: that role is removed first, by the command below.
 */
export const deleteUser = async (
    db: Db,
    userId: string,
): Promise<'deleted' | 'admin' | 'not_found'> => {
    const deleted = await db
        .delete(users)
        .where(
            and(
                eq(users.id, userId),
                eq(users.isSystem, false),
                eq(users.isAdmin, false),
            ),
        )
        .returning({ id: users.id });
    if (deleted.length > 0) return 'deleted';
    return (await isAdmin(db, userId)) ? 'admin' : 'not_found';
};

/**
 * Makes someone an admin, or no longer one. No route runs it, only
 * apps/web/scripts/set-admin.ts, from a Cloudflare login.
 */
export const setAdminQuery = (db: Db, username: string, makeAdmin: boolean) =>
    db
        .update(users)
        .set({ isAdmin: makeAdmin })
        .where(
            and(
                eq(users.username, username),
                eq(users.isSystem, false),
                // An address nobody has shown is theirs isn't enough.
                makeAdmin ? eq(users.emailVerified, true) : undefined,
            ),
        )
        .returning({ username: users.username });

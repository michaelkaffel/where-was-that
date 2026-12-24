import { eq } from 'drizzle-orm';
import type { Db } from '.';
import { users } from './schema';

/** The user's avatar key: null without a photo, undefined without a user. */
export const findAvatarKey = async (
    db: Db,
    id: string,
): Promise<string | null | undefined> => {
    const [user] = await db
        .select({ avatarKey: users.avatarKey })
        .from(users)
        .where(eq(users.id, id));
    return user?.avatarKey;
};

/** Returns whether the user still exists. */
export const setAvatarKey = async (
    db: Db,
    id: string,
    avatarKey: string | null,
): Promise<boolean> => {
    const updated = await db
        .update(users)
        .set({ avatarKey, updatedAt: new Date().toISOString() })
        .where(eq(users.id, id))
        .returning({ id: users.id });
    return updated.length > 0;
};

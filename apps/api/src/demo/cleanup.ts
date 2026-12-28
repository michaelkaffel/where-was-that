import { createDb } from '../db';
import { deleteExpiredDemo, listExpiredDemos } from '../db/demo';
import { deleteUserPhotos } from '../photos/storage';

/** The most one run deletes; the next takes the rest. */
const DEMOS_PER_RUN = 500;

/**
 * Deletes demos past their end (DESIGN.md, Demo mode): what each visitor
 * uploaded, then the account and, through the tables' cascades, all it owns.
 * In that order, so if R2 fails, the account is still there to try again
 * from. One that fails is logged and doesn't stop the others.
 */
export const deleteExpiredDemos = async (
    env: Pick<Env, 'DB' | 'PHOTOS'>,
): Promise<void> => {
    const db = createDb(env.DB);
    const expired = await listExpiredDemos(db, DEMOS_PER_RUN);
    let deleted = 0;
    for (const id of expired) {
        try {
            await deleteUserPhotos(env.PHOTOS, id);
            await deleteExpiredDemo(db, id);
            deleted++;
        } catch (error) {
            console.error(error);
        }
    }
    if (expired.length > 0) {
        console.log('DemoCleanup', { expired: expired.length, deleted });
    }
};

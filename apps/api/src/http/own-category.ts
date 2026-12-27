import type { Db } from '../db';
import { findCategory } from '../db/categories';
import { ApiFailure } from './failure';

export const categoryNotFound = () =>
    new ApiFailure(404, 'category_not_found', 'That category no longer exists');

/**
 * A place goes only in one of the user's own categories. The foreign key
 * alone would accept anyone's.
 */
export const requireOwnCategory = async (
    db: Db,
    userId: string,
    id: string,
): Promise<void> => {
    if ((await findCategory(db, userId, id)) === undefined) {
        throw categoryNotFound();
    }
};

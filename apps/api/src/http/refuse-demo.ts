import type { Db } from '../db';
import { isDemo } from '../db/demo';
import { ApiFailure } from './failure';

/** Keeps demo accounts away from real ones (DESIGN.md, Demo mode). */
export const refuseDemo = async (db: Db, userId: string): Promise<void> => {
    if (await isDemo(db, userId)) {
        throw new ApiFailure(
            403,
            'demo_account',
            "A demo account can't do that",
        );
    }
};

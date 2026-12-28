import { lte } from 'drizzle-orm';
import type { Db } from '.';
import { sessions, verifications } from './schema';

/**
 * Deletes sign-ins that have ended, with the IP address and browser each one
 * keeps, and emailed links that no longer work (DESIGN.md, Authentication).
 * Better Auth refuses them once expired, but a sign-in's row would stay for
 * good unless the same browser came back.
 */
export const deleteExpiredSignIns = async (db: Db): Promise<void> => {
    const now = new Date().toISOString();
    await db.batch([
        db.delete(sessions).where(lte(sessions.expiresAt, now)),
        db.delete(verifications).where(lte(verifications.expiresAt, now)),
    ]);
};

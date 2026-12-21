import { v7 as uuidv7 } from 'uuid';
import * as z from 'zod';

/**
 * Every row id is a UUIDv7. Its leading timestamp makes ids sort by creation
 * time and keeps index inserts in order, and its random bits make it safe to
 * create on a device with no signal: a retried sync sends the same id, so the
 * API can ignore the duplicate (DESIGN.md, Offline capture and sync).
 *
 * Lowercase only, so one id can't arrive in two spellings and get past that
 * duplicate check.
 */
export const idSchema = z.uuid({ version: 'v7' }).lowercase();

export type Id = z.infer<typeof idSchema>;

/** A new UUIDv7, in creation order even when several are made in the same millisecond. */
export const newId = (): Id => uuidv7();

/**
 * User ids are UUIDv7 too: Better Auth makes them with newId
 * (apps/api/src/auth). A separate name keeps the contract readable.
 */
export const userIdSchema = idSchema;

export type UserId = z.infer<typeof userIdSchema>;

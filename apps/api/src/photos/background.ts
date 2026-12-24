import { waitUntil } from 'cloudflare:workers';

/**
 * Runs R2 cleanup after the response: what the user asked for is already
 * done, so a failure is logged (for Workers Issues) and leaves only an
 * unused file.
 */
export const inBackground = (work: Promise<void>): void => {
    waitUntil(work.catch((error: unknown) => console.error(error)));
};

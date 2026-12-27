// Runs statements against one D1 database, for the scripts beside this file:
// on Cloudflare through the cf CLI's login, or the local one.
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { runnerImport } from 'vite';

/** Written by Drizzle, with every value bound. */
export type Statement = { sql: string; params: string[] };

/** One statement's answer: the rows it returned. */
type Result = { results: Record<string, unknown>[] };

/**
 * Loads one of the API's modules through Vite, since Node can't resolve them
 * by itself.
 */
export const load = async <T>(path: string) =>
    (await runnerImport<T>(path)).module;

/** `cf d1 query` has no local mode, so this opens the local state itself. */
const runLocal = async (
    databaseId: string,
    statements: Statement[],
): Promise<Result[]> => {
    const miniflare = new Miniflare(
        convertV4MiniflareOptions({
            modules: true,
            script: 'export default {}',
            d1Databases: { DB: databaseId },
            resourcePersistencePath: resolve('.cloudflare/state/v3'),
            // So it can run beside `pnpm dev`, as the cf CLI's --local does.
            unsafeEnableSharedStorage: true,
        }),
    );
    try {
        const d1 = await miniflare.getD1Database('DB');
        return await d1.batch<Record<string, unknown>>(
            statements.map(({ sql, params }) =>
                d1.prepare(sql).bind(...params),
            ),
        );
    } finally {
        await miniflare.dispose();
    }
};

const runRemote = async (
    databaseId: string,
    statements: Statement[],
): Promise<Result[]> => {
    const { stdout } = await promisify(execFile)('pnpm', [
        'exec',
        'cf',
        'd1',
        'query',
        databaseId,
        '--batch',
        JSON.stringify(statements),
    ]);
    const results: unknown = JSON.parse(stdout);
    // Anything but a success for every statement is a failure.
    if (
        !Array.isArray(results) ||
        !results.every(
            (result: { success?: unknown } | null) => result?.success === true,
        )
    ) {
        throw new Error(`The database refused: ${stdout}`);
    }
    return results as Result[];
};

/** All of them or none, in one batch. */
export const run = (
    databaseId: string,
    statements: Statement[],
    { local }: { local: boolean },
) => (local ? runLocal : runRemote)(databaseId, statements);

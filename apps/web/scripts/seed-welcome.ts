// Seeds the welcome friend into one database (DESIGN.md, Friends and
// sharing): the account and places in apps/api/src/welcome/content.ts. Safe
// to run again; CI does on every deploy, after migrating.
//
// Usage: node scripts/seed-welcome.ts <database-id> [--local]
import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { runnerImport } from 'vite';

// Vite loads the API's modules, which Node can't resolve by itself. Nothing
// here connects to the database: Drizzle only writes the statements.
const load = async <T>(path: string) => (await runnerImport<T>(path)).module;

const buildStatements = async () => {
    const [{ createDb }, { welcomeContent }, { seedStatements }] =
        await Promise.all([
            load<typeof import('../../api/src/db/index.ts')>(
                '../api/src/db/index.ts',
            ),
            load<typeof import('../../api/src/welcome/content.ts')>(
                '../api/src/welcome/content.ts',
            ),
            load<typeof import('../../api/src/welcome/seed.ts')>(
                '../api/src/welcome/seed.ts',
            ),
        ]);
    return seedStatements(createDb({} as D1Database), welcomeContent);
};

type Statements = Awaited<ReturnType<typeof buildStatements>>;

/** `cf d1 query` has no local mode, so this opens the local state itself. */
const seedLocal = async (databaseId: string, statements: Statements) => {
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
        await d1.batch(
            statements.map(({ sql, params }) =>
                d1.prepare(sql).bind(...params),
            ),
        );
    } finally {
        await miniflare.dispose();
    }
};

const seedRemote = async (databaseId: string, statements: Statements) => {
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
        throw new Error(`Seeding failed: ${stdout}`);
    }
};

const [databaseId, ...flags] = process.argv.slice(2);
if (databaseId === undefined || flags.some((flag) => flag !== '--local')) {
    throw new Error('Usage: seed-welcome.ts <database-id> [--local]');
}
const statements = await buildStatements();
await (flags.includes('--local') ? seedLocal : seedRemote)(
    databaseId,
    statements,
);
console.log(`The welcome friend is seeded (${statements.length} statements).`);

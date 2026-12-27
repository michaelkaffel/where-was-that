// Seeds the welcome friend into one database (DESIGN.md, Friends and
// sharing): the account and places in apps/api/src/welcome/content.ts. Safe
// to run again; CI does on every deploy, after migrating.
//
// Usage: node scripts/seed-welcome.ts <database-id> [--local]
import { load, run } from './d1.ts';

// Nothing here connects to the database: Drizzle only writes the statements.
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

const [databaseId, ...flags] = process.argv.slice(2);
if (databaseId === undefined || flags.some((flag) => flag !== '--local')) {
    throw new Error('Usage: seed-welcome.ts <database-id> [--local]');
}
const statements = await buildStatements();
await run(databaseId, statements, { local: flags.includes('--local') });
console.log(`The welcome friend is seeded (${statements.length} statements).`);

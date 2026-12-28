// Seeds the accounts the app comes with into one database: the welcome friend
// (apps/api/src/welcome/content.ts) and the demo's friends
// (apps/api/src/demo/content.ts). Safe to run again; CI does on every deploy,
// after migrating (DESIGN.md, Friends and sharing).
//
// Usage: node scripts/seed.ts <database-id> [--local]
import { load, run } from './d1.ts';

// Nothing here connects to the database: Drizzle only writes the statements.
const buildStatements = async () => {
    const [
        { createDb },
        { welcomeFriend },
        { demoAccounts },
        { seedStatements },
    ] = await Promise.all([
        load<typeof import('../../api/src/db/index.ts')>(
            '../api/src/db/index.ts',
        ),
        load<typeof import('../../api/src/welcome/content.ts')>(
            '../api/src/welcome/content.ts',
        ),
        load<typeof import('../../api/src/demo/content.ts')>(
            '../api/src/demo/content.ts',
        ),
        load<typeof import('../../api/src/seed/account.ts')>(
            '../api/src/seed/account.ts',
        ),
    ]);
    const db = createDb({} as D1Database);
    return [welcomeFriend, ...demoAccounts].flatMap((account) =>
        seedStatements(db, account),
    );
};

const [databaseId, ...flags] = process.argv.slice(2);
if (databaseId === undefined || flags.some((flag) => flag !== '--local')) {
    throw new Error('Usage: seed.ts <database-id> [--local]');
}
const statements = await buildStatements();
await run(databaseId, statements, { local: flags.includes('--local') });
console.log(
    `The welcome friend and demo friends are seeded (${statements.length} statements).`,
);

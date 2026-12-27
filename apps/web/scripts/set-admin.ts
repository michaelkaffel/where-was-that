// Makes someone an admin, or with --remove no longer one: the only way to
// (DESIGN.md, Admin panel). Run it through package.json's admin:* scripts,
// such as `pnpm --filter @wwt/web admin:staging sam_walker`.
//
// Usage: node scripts/set-admin.ts <database-id> [--local] <username> [--remove]
import { parseArgs } from 'node:util';
import { load, run } from './d1.ts';

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { local: { type: 'boolean' }, remove: { type: 'boolean' } },
});
const [databaseId, name, ...rest] = positionals;
if (databaseId === undefined || name === undefined || rest.length > 0) {
    throw new Error(
        'Usage: set-admin.ts <database-id> [--local] <username> [--remove]',
    );
}
const username = name.replace(/^@/, '').toLowerCase();
const { local = false, remove = false } = values;

const [{ createDb }, { setAdminQuery }] = await Promise.all([
    load<typeof import('../../api/src/db/index.ts')>('../api/src/db/index.ts'),
    load<typeof import('../../api/src/db/admin.ts')>('../api/src/db/admin.ts'),
]);
// Nothing here connects to the database: Drizzle only writes the statement.
const { sql, params } = setAdminQuery(
    createDb({} as D1Database),
    username,
    !remove,
).toSQL();
const [result] = await run(
    databaseId,
    // SQLite turns them back into its column's type.
    [{ sql, params: params.map(String) }],
    { local },
);
if (result?.results.length !== 1) {
    console.error(
        `Nothing changed: no account here is @${username} with a confirmed email.`,
    );
    process.exitCode = 1;
} else {
    console.log(`@${username} is ${remove ? 'no longer' : 'now'} an admin.`);
}

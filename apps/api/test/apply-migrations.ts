import { applyD1Migrations, type D1Migration, env } from 'cloudflare:test';

// Brings the test D1 up to date before each test file. Migrations already
// applied are skipped, the same bookkeeping `cf d1 migrations apply` uses.
// TEST_MIGRATIONS is a test-only binding set in vitest.config.ts.
const { TEST_MIGRATIONS } = env as typeof env & {
    TEST_MIGRATIONS: D1Migration[];
};

await applyD1Migrations(env.DB, TEST_MIGRATIONS);

import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

// API tests run inside the Workers runtime, with the Worker's bindings from
// apps/web/cloudflare.config.ts and a local D1 that has every migration
// applied (test/apply-migrations.ts).
export default defineConfig({
    plugins: [
        cloudflareTest(async () => ({
            config: '../web/cloudflare.config.ts',
            miniflare: {
                bindings: {
                    TEST_MIGRATIONS: await readD1Migrations('./migrations'),
                    // A fixed secret for tests only; real ones are Worker
                    // secrets (DESIGN.md, Authentication).
                    BETTER_AUTH_SECRET:
                        'test-only-secret-not-used-anywhere-else-0000000',
                },
            },
        })),
    ],
    test: {
        setupFiles: ['./test/apply-migrations.ts'],
    },
});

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
                // A small piece of the real basemap (test/fixtures/README.md).
                dataBlobBindings: {
                    TEST_MAP: './test/fixtures/20261222-sample.pmtiles',
                    // A real JPEG, 32 by 20.
                    TEST_JPEG: './test/fixtures/photo.jpg',
                },
                bindings: {
                    TEST_MIGRATIONS: await readD1Migrations('./migrations'),
                    // A fixed secret for tests only; real ones are Worker
                    // secrets (DESIGN.md, Authentication).
                    BETTER_AUTH_SECRET:
                        'test-only-secret-not-used-anywhere-else-0000000',
                    // A made-up Google client; tests stand in for Google's
                    // token endpoint (src/auth/google.test.ts).
                    GOOGLE_CLIENT_ID: 'test-client.apps.googleusercontent.com',
                    GOOGLE_CLIENT_SECRET: 'test-only-google-secret',
                    // Never sent: tests stand in for the geocoder.
                    GEOAPIFY_API_KEY: 'test-only-geoapify-key',
                    // Never sent: tests stand in for Turnstile.
                    TURNSTILE_SECRET_KEY: 'test-only-turnstile-secret',
                },
            },
        })),
    ],
    test: {
        setupFiles: ['./test/apply-migrations.ts'],
        // Password hashing is deliberately slow (PBKDF2 at 600k iterations,
        // in JavaScript), so auth tests take seconds; CI runners are slower.
        // Setup signs users up too, so it gets as long.
        testTimeout: 20_000,
        hookTimeout: 20_000,
    },
});

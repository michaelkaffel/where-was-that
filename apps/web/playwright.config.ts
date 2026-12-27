// End-to-end tests: real browsers against the built app and Worker, served
// locally by `vite preview` with the production headers (DESIGN.md, Testing).
// Docs: https://playwright.dev/docs/test-configuration
import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const isCI = Boolean(process.env.CI);

export default defineConfig({
    testDir: './e2e',
    fullyParallel: true,
    // A stray test.only fails CI instead of silently skipping the rest.
    forbidOnly: isCI,
    retries: isCI ? 2 : 0,
    reporter: isCI ? [['github'], ['html', { open: 'never' }]] : 'list',
    use: {
        baseURL: `http://localhost:${PORT}`,
        // Of the attempt that failed, not its retry: a rare failure may not
        // happen twice. Open one with `playwright show-trace`.
        trace: 'retain-on-failure',
        screenshot: 'only-on-failure',
    },
    // A desktop browser, and the phone most people will log places from:
    // Safari's engine has its own quirks (photo encoding, PWA install).
    projects: [
        { name: 'desktop chrome', use: { ...devices['Desktop Chrome'] } },
        { name: 'mobile safari', use: { ...devices['iPhone 15'] } },
    ],
    webServer: {
        // A production build, so the tests see what deploys: the bundled
        // app, the Worker, and the _headers file. Bindings stay local; the
        // build binds the production database id, so its local copy is
        // migrated first (local only: --local never reaches Cloudflare).
        command: `pnpm db:migrate:local-production && pnpm map:local && pnpm build && pnpm preview --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}/api/health`,
        reuseExistingServer: !isCI,
        timeout: 120_000,
    },
});

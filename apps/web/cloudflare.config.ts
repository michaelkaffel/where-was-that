// The one Worker: it serves the React app as static assets and the Hono API
// (apps/api) under /api/*. Read by the cf CLI and the Cloudflare Vite plugin.
// Docs: https://developers.cloudflare.com/cf/projects/cloudflare-config/
// After changing this file, run `pnpm --filter @wwt/web cf-typegen` and commit
// .cloudflare/types; `pnpm typecheck` fails while they're stale.
import { defineConfig } from 'cf/config';
import * as entrypoint from '../api/src/index.ts' with { type: 'cf-worker' };

export default defineConfig({
    worker: {
        name: 'where-was-that',
        // The Workers runtime behavior this code is written against. Raise it
        // deliberately, after reading the changes it opts into.
        compatibilityDate: '2026-12-16',
        entrypoint,
        assets: {
            // Unknown paths get index.html, so client-side routes load the app.
            notFoundHandling: 'single-page-application',
            // The API answers its own paths, including its JSON 404s.
            runWorkerFirst: ['/api/*'],
        },
    },
});

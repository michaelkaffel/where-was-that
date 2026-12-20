# Where Was That v2

[![CI](https://github.com/michaelkaffel/where-was-that/actions/workflows/ci.yml/badge.svg)](https://github.com/michaelkaffel/where-was-that/actions/workflows/ci.yml)

A rebuild of [Where Was That](https://where-was-that.com), an app for logging and revisiting outdoor places, with friends and sharing, custom categories, and offline capture.

TypeScript throughout: React + Vite and a Hono API served by one Cloudflare Worker, D1 via Drizzle, images on R2.

Work in progress. The design and build order are in [`docs/DESIGN.md`](docs/DESIGN.md); progress is in [`docs/ROADMAP.md`](docs/ROADMAP.md).

## Development

Needs Node 24 (see `.nvmrc`) and pnpm, which Node's corepack provides at the version pinned in `package.json`.

```sh
nvm use
corepack enable
pnpm install
```

| Command | Does |
| --- | --- |
| `pnpm dev` | Runs Vite with Cloudflare's plugin: the app and the Worker's API together, at http://localhost:5173 (try `/api/health`) |
| `pnpm --filter @wwt/web build` | Builds the app and the production Worker into `apps/web/.cloudflare/output`, for `cf deploy --prebuilt`; add `-- --mode staging` for staging. `preview` serves the build locally |
| `pnpm typecheck` | Type-checks every package, and checks the Worker's generated types and the database migrations are current |
| `pnpm test` | Vitest, in every package that has tests; the API's run in the Workers runtime against a local D1 |
| `pnpm --filter @wwt/api db:generate` | Writes a migration for changes to `apps/api/src/db/schema.ts` |
| `pnpm --filter @wwt/web db:migrate:local` | Applies migrations to the local D1 that `pnpm dev` uses |
| `pnpm --filter @wwt/web db:migrate:staging` / `db:migrate:production` | Applies migrations to that environment's D1 database (needs `cf auth login`) |
| `pnpm --filter @wwt/web test:e2e` | Playwright: builds the app, serves it with `vite preview`, and runs `apps/web/e2e` in Chrome and iPhone WebKit. First run `pnpm --filter @wwt/web exec playwright install chromium webkit` once |
| `pnpm lint` | ESLint, with type-aware rules |
| `pnpm format` / `pnpm format:check` | Prettier: write, or check only |

The Worker is configured in `apps/web/cloudflare.config.ts` and run by Cloudflare's `cf` CLI and Vite plugin. After changing that file, regenerate the Worker's types with `pnpm --filter @wwt/web cf-typegen` and commit `apps/web/.cloudflare/types`.

Workspace layout: `apps/api` (Hono API on Cloudflare Workers), `apps/web` (React + Vite app, and the Worker's config), `packages/shared` (zod schemas and plan limits used by both).

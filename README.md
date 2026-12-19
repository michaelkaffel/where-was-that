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
| `pnpm dev` | Runs the Worker locally with `wrangler dev`, at http://localhost:8787 (try `/api/health`) |
| `pnpm typecheck` | Type-checks every package, and checks the Worker's generated types are current |
| `pnpm test` | Vitest, in every package that has tests |
| `pnpm lint` | ESLint, with type-aware rules |
| `pnpm format` / `pnpm format:check` | Prettier: write, or check only |

After changing `apps/api/wrangler.jsonc`, regenerate the Worker's types with `pnpm --filter @wwt/api cf-typegen` and commit `worker-configuration.d.ts`.

Workspace layout: `apps/api` (Hono API on Cloudflare Workers), `apps/web` (React + Vite app), `packages/shared` (zod schemas and plan limits used by both).

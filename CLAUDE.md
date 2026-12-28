# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What This Is

**Where Was That v2** — a ground-up rebuild of Where Was That (https://where-was-that.com), an app for logging and revisiting outdoor places (campsites, hikes, overlooks) with photos, notes, map pins and favorites. v2 adds friends and view-only sharing, custom categories, offline capture with sync, downloadable maps, a redesigned dashboard, a free tier with payment seams, and a per-visitor demo mode.

Built and maintained solo by Michael. It is a portfolio piece for his freelance practice, "Down By The River Development", so code quality, docs and the PR history are part of the product.

**Terms:** *v1* is the live MERN app being replaced (repo `where-was-that-v1`); *v2* is this rebuild. For what v2 ships with, say *at launch*; for deferred features, *after launch*. Don't use "v1"/"v2" for those.

**`docs/DESIGN.md` is the source of truth** for every product and architecture decision: schema, auth, sharing rules, offline sync, plan limits, demo mode, brand kit and the build order. Read the relevant section before building a feature. If a decision changes, update DESIGN.md in the same PR.

## Status

_Last updated: 2026-12-28_

**Progress is tracked in `docs/ROADMAP.md`:** read it to see what's done and what's next. Steps 1 (monorepo, tooling, CI) and 2 (the shared zod schemas, with Vitest) are done, and so is **step 3**, the backend and web app scaffold: the Hono app runs on Workers, and the toolchain moved from wrangler to the `cf` CLI and Cloudflare's Vite plugin, the React app is served with the API by the one Worker (`pnpm dev`), and the app's tables are in D1 through Drizzle, tested against a local D1; staging and production are modes of the Worker config, each with its own D1 database, migrated; Playwright runs smoke tests in Chrome and iPhone WebKit in CI; errors go to Workers Logs and Issues, browser errors included; `main` deploys staging to `beta.where-was-that.com` from CI, migrating first, and each PR gets a preview on its own D1 database; **step 4** (auth) is done: Better Auth runs at `/api/auth/*` with email and password sign-in, PBKDF2 hashing and `__Host-` session cookies, rate-limited per caller and per account, with email verification required, password reset through Resend, and Google login with PKCE (DESIGN.md, Authentication); the web app has its auth pages (React Router, design tokens for light and dark mode); and the account settings page at `/settings` covers profile, email (approved by the current address), password, Google link and deleting, with a 5-minute recent sign-in for deleting and unlinking. **Step 5** (porting the existing features) is done too: custom categories are done (`/api/categories`, the defaults created at signup, `requireCanAdd`, a map color for each, on TanStack Query), and so are the places and notes API (`/api/places`), the basic map (MapLibre, with tiles from R2 at `/api/map`), and the place form (`/places/new`), and the place page (`/places/:id`: notes, editing, deleting and favorites), and photos (one per place, through `/api/places/:id/photo`), and avatars (`/api/users/me/avatar`; initials without a photo), and address search on the place form (`/api/addresses`, through Geoapify), and the favorites filter (`?favorites=1`, on the map and the lists), and v1's user journey as an end-to-end test (`apps/web/e2e/journey.spec.ts`). **Step 6** (friends, sharing and notifications) is done as well: friend requests, unfriending and blocking are done (`/api/friends`, `/api/blocks`, the page at `/friends`, and Blocked people in settings), and so are invite links (`/api/invites`, opened at `/invite#<token>`), in-app notifications (`/api/notifications`, the bell in the header) and view-only sharing (`/api/places/:id/shares`, `/api/shared`, the pages at `/shared`, friends' pins on the main map, and saved copies through `/api/shared/:id/copy`), and the welcome friend every new account starts with (`apps/api/src/welcome`). **Step 7** (dashboard, activity and admin) is done: the dashboard is the home page (the map, places, friends and the activity feed from `/api/activity`), and admins have `/admin` (`/api/admin`: accounts, plans, password resets, deleting). **Step 8** (demo mode) is done: its content and demo friends (`apps/api/src/demo`), per-visitor demo accounts (`/api/auth/sign-in/demo`, behind Turnstile, walled off from real users), the hourly cleanup of expired ones, and keeping a demo as a real account (`/api/auth/keep-demo`, the page at `/keep-demo`). **Step 9** (the frontend redesign) is under way: the direction is chosen (map first; DESIGN.md, Brand kit), and the brand colors, self-hosted font, logo files (`docs/brand`), shared header (`apps/web/src/header`), map colors, the map-first dashboard (`apps/web/src/dashboard`, on the panel layout in `apps/web/src/layout`) the photo-first place page (`apps/web/src/places/PlaceLayout.tsx`), the landing page (`apps/web/src/landing`) and the privacy and accessibility policy (`apps/web/src/policy`, at `/privacy`: change it with any new service, cookie or kind of data) are in, and so is the demo banner's link to Down By The River Development; the upgrade prompts are next. Each step ships as one or more PRs.

GitHub: a ruleset on `main` requires a PR and passing "Typecheck, lint and format", "Test", "Audit" and "End-to-end" checks, with no bypass. The `staging` environment holds the Cloudflare deploy secrets and allows only `main`; the `preview` environment holds a narrower token for PR previews.

Done already (outside this repo):
- The v1 GitHub repo was renamed `where-was-that-v1`. It will be archived only at v2 launch (archiving makes it read-only and would block v1 fixes).
- This folder was created with this file, `docs/DESIGN.md`, a `.gitignore` and a README.
- The GitHub repo exists: `michaelkaffel/where-was-that`, **public**. Never commit secrets or machine-specific files.

## Stack (decided)

| Layer | Choice |
|---|---|
| Language | TypeScript throughout |
| Repo | pnpm workspaces: `apps/web`, `apps/api`, `packages/shared` |
| Runtime and hosting | One Cloudflare Worker serves the React app (static assets) and the API under `/api/*` on the same origin |
| Cloudflare tooling | The `cf` CLI with `cloudflare.config.ts`, and Cloudflare's Vite plugin (v2) for dev and build; not wrangler |
| API | Hono |
| Database | Cloudflare D1 (SQLite) via Drizzle, with D1 migrations |
| Images | R2; compressed in the browser (1600 px display plus 400 px thumbnail, WebP; Safari can only make JPEG, which the Worker converts to WebP), uploaded and served through the API, one private bucket per environment |
| Auth | Better Auth: D1 sessions in an httpOnly `__Host-` cookie (never localStorage), PBKDF2 at 600k iterations in JavaScript (`@noble/hashes`; Cloudflare caps Web Crypto's PBKDF2 at 100k), Google login with PKCE, email verification and password reset |
| Email | Resend |
| Frontend | React + Vite, CSS Modules with design tokens (light and dark), Radix Primitives for accessible components |
| Frontend state | TanStack Query for API data, the URL for filters and the open place, component state and small contexts for the rest; no Redux (DESIGN.md, Frontend state) |
| Maps | MapLibre with Protomaps (PMTiles) on R2, for downloadable offline areas |
| Offline | PWA, IndexedDB outbox (Dexie), device-made UUIDv7 ids |
| Shared contract | zod schemas in `packages/shared`, used by API and web; plan limits defined once there |
| Testing | Vitest (unit, and API against a local D1; React components with Testing Library in jsdom), Playwright end-to-end (Chrome and iPhone WebKit, against a production build via `vite preview`) |
| Monitoring | Workers Logs and Workers Issues; browser errors are posted to `/api/client-errors` and logged there. Sentry only if needed later |
| Environments | Staging and production (separate D1 databases); a preview deploy per PR; until launch, `main` deploys staging to `beta.where-was-that.com`; at launch, a `dev` branch deploys staging there and `main` deploys production to `where-was-that.com`, with beta behind Cloudflare Access |

Not used in v2: Express, MongoDB/Mongoose, Google Cloud (Cloud Functions, GCS, Firebase), React-Bootstrap, Redux Toolkit, Tailwind, Create React App, server-side Sharp.

## Dev Patterns & Workflow

Carried over from v1; Michael expects these:

- **Each change ships as its own PR**, validated through CI, merged before the next begins. Branch first; never commit to `main` directly.
- **Infrastructure before features:** tooling, CI and config fixes ship as separate PRs before the features that need them.
- **Conventional commits.** Draft a markdown PR description for non-trivial changes.
- **Docs in the same PR:** tick the PR's items in `docs/ROADMAP.md`; update `docs/DESIGN.md` (and this file's Status section) when a change affects them; flag it when that hasn't happened.
- **Step-by-step verification:** share terminal output before moving on; don't skip ahead. Test locally before deploying; spot-check after deploying.
- **Log deferred decisions** with their rationale, in DESIGN.md.
- **Pin CLI versions** in CI (for example `cf`). A lesson from v1: wrapper actions that call `@latest` broke deploys.
- React: arrow-function components with a separate `export default`; single quotes; `async/await`, not `.then()` chains.
- Data flow to keep in mind: UI → shared zod schema → Hono route → Drizzle/D1 → JSON → UI.
- **SQL safety:** query only through Drizzle; never build SQL from text. Lint fails on `sql.raw()`, `sql.identifier()`, the raw D1 binding and `$client`. Map user-chosen columns from a zod enum, use `containsText` for LIKE searches, and quote FTS5 input as a phrase (DESIGN.md, SQL safety).
- **Request hardening:** security headers come from `packages/shared/src/security.ts` (the API sets them; the web build writes `_headers`); `/api` refuses cross-origin writes and bodies over 100 KB (photo uploads get about 1.6 MB); lint in `apps/web` bans raw-HTML APIs. Loosen the CSP one directive at a time, with the reason in DESIGN.md. Every route needs a test that another user is refused (DESIGN.md, Request hardening).
- **Plans:** limit checks read `users.plan` from the database and go through one helper, `requireCanAdd`; no user-callable route or Better Auth field (`input: false`) can set a plan. Only a verified webhook changes the plan once charging starts (DESIGN.md, Plans and payments).

## v1 (reference only)

v1 lives at `../where-was-that-fullstack` (GitHub: `where-was-that-v1`). It is a MERN app (React-Bootstrap, Express on Cloud Functions gen2, MongoDB Atlas, GCS) and **stays live in production until v2 launches**. Sessions here can read it automatically: Michael's git-ignored `.claude/settings.local.json` adds it via `permissions.additionalDirectories`. Without that file, start a session with `--add-dir ../where-was-that-fullstack`.

- **Read it** to port behavior: place and notes routes (`server/routes/placeRouter.js`), the category map (`client/src/components/CategoryMap.js`), onboarding carousel copy, Google OAuth flow (`server/routes/users.js`, `server/authenticate.js`), and the Playwright user journey on its `feature/playwright-e2e` branch (`e2e/tests/userJourney.spec.js`).
- **Don't copy its patterns.** Most of its workarounds (`restoreRawBody`, manual Passport auth, Sharp binary targets) exist only because of Cloud Functions and don't apply here.
- **Never edit v1 from a v2 session.** v1 fixes happen in a separate Claude session opened in the v1 folder, using v1's own CLAUDE.md, branches and CI.
- Data is not migrated: v2 starts fresh.

## Infrastructure notes

- **Domain:** `where-was-that.com` DNS is already on Cloudflare. `api.where-was-that.com` is taken by v1's `api-proxy` Worker (it fronts the v1 Cloud Function). Don't reuse that hostname until v1 is retired. v2's staging is `beta.where-was-that.com`, before and after launch; production takes over the apex at launch (DESIGN.md, Environments).
- **Google OAuth:** v1's and v2's OAuth clients both live in the GCP project `wherewasthat-auth`, sharing its consent screen; v2's lists its own redirect URIs (beta and localhost:5173 now, the apex at launch), so v2 work can't break v1 login.
- **Workers paid plan ($5/month)** is required now that login exists: PBKDF2 hashing (about a second of CPU) exceeds the free plan's CPU limit per request.
- **Local isn't the platform:** local workerd allowed PBKDF2 above 100k iterations; Cloudflare refuses it. Check anything that leans on platform limits on the PR's preview before merging.
- **Worker secrets:** `BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `GEOAPIFY_API_KEY` and `TURNSTILE_SECRET_KEY` are set on each Worker (and `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` on staging and production only: previews have no Google login), in the `preview` GitHub environment for previews, and in the git-ignored `apps/web/.dev.vars` locally (copy `.dev.vars.example`). See DESIGN.md, Environments, Secrets. A production build served by `vite preview` binds the production database id, so its local copy needs `pnpm --filter @wwt/web db:migrate:local-production`; Playwright's web server runs it first (the `db:migrate:local` script migrates the dev placeholder).
- **Cloudflare tooling:** the `cf` CLI (1.4.0) and `@cloudflare/vite-plugin` (2.2.3) are pinned exactly in `apps/web`; wrangler isn't used. The Worker's config is `apps/web/cloudflare.config.ts` (the Vite plugin reads it only from the Vite root), one config per mode (`development`, `test`, `staging`, and `production`, which is `vite build`'s default), with staging and production each on its own D1 database; it imports `apps/api/src/worker.ts` as the entrypoint (the Hono app in `index.ts`, plus what runs on a schedule). `vite build` writes `.cloudflare/output`, which `cf deploy --prebuilt` deploys. After changing the config, run `pnpm --filter @wwt/web cf-typegen` and commit `apps/web/.cloudflare/types`; `pnpm typecheck` fails if it's stale. The compatibility date (2026-12-16) turns on Node.js compatibility by default. pnpm runs install scripts only for packages listed under `allowBuilds` in `pnpm-workspace.yaml` (esbuild, workerd), refuses versions less than a day old, and refuses provenance downgrades (DESIGN.md, Supply chain); a fresh release can't be installed until it's a day old. Dependabot opens weekly grouped update PRs; CI's Audit job fails on moderate or worse advisories in production dependencies.
- **Node:** `cf` needs Node 22.19 or later; `.nvmrc` pins Node 24 (Michael uses nvm). pnpm comes from corepack, pinned by `packageManager` in the root `package.json`. In Claude's shell, run `source ~/.nvm/nvm.sh && nvm use` first: it starts on an older Node.
- **Database:** the schema is `apps/api/src/db/schema.ts`. After changing it, run `pnpm --filter @wwt/api db:generate` and commit the new file in `apps/api/migrations` (never edit an applied migration, including one a PR's preview has applied); `pnpm typecheck` fails if they've drifted. Apply them locally with `pnpm --filter @wwt/web db:migrate:local`. CI's staging deploy applies them to staging before deploying, and each PR's preview to the shared preview database, whose data lasts between PRs (the cleanup resets it only when it has a migration `main` doesn't); until launch, Michael applies production's with `db:migrate:production` from his `cf auth login` session (DESIGN.md, Environments). API tests run in the Workers runtime and apply every migration to a test D1 first.
- **Welcome friend:** the account every new user starts out friends with, and its places, are in `apps/api/src/welcome/content.ts`, with photos in `apps/web/public/seed/welcome`. CI seeds staging and the preview database after each deploy (`db:seed:*` in `apps/web`); run `pnpm --filter @wwt/web db:seed:local` to have it in local dev (DESIGN.md, Friends and sharing). The demo's places and friends are in `apps/api/src/demo/content.ts`, with photos in `apps/web/public/seed/demo`; the same commands seed the friends.
- **Admins** are made only by a command: `pnpm --filter @wwt/web admin:staging <username>` (or `admin:local`, `admin:preview`, `admin:production`; `--remove` undoes it) (DESIGN.md, Admin panel).
- **Map:** the basemap is one 36 GB file, North and Central America only, in the R2 bucket `where-was-that-map`, shared by every environment (DESIGN.md, Maps). Run `pnpm --filter @wwt/web map:local` once to load the sample for local dev; Playwright's web server does it itself.
- **`@wwt/shared` is side-effect free** (`"sideEffects": false` in its package.json), so the web bundle keeps only the schemas it imports. Keep module-level code in it pure: no `z.config()`, global registries or polyfills at import time.
- **TypeScript is held at 6.0** until typescript-eslint supports 7 (see DESIGN.md, Deferred decisions).
- **Launch (build step 11):** add the `dev` branch (staging to beta) so `main` deploys production, point `where-was-that.com` at v2, put beta behind Cloudflare Access, then retire Firebase, the Cloud Function, Atlas, GCS and the `api-proxy` Worker; archive the v1 repo; consolidate or delete the Google Cloud projects.

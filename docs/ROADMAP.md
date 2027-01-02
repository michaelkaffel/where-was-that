# Roadmap

Progress through the build order in [`DESIGN.md`](DESIGN.md#recommendation-and-next-steps). DESIGN.md says *what* each step is and why; this file tracks *where things stand*. Each PR ticks its own items here, in the same PR. Items are planned PRs unless marked otherwise, and may split or merge as work starts.

**Now:** step 5, porting the existing features, is done. Step 6 (friends, sharing and notifications) is done too: friend requests, invite links, in-app notifications, view-only sharing, friends' places on the map, saved copies, and the welcome friend. Step 7 (dashboard, activity and admin) is done as well: the home page is the dashboard, with recent places, category links, friends and the activity feed around the map, and admins have a panel for accounts and plans. Step 8 (demo mode) is done: visitors can start a demo of their own, with sample places, photos and demo friends, and keep it as a real account; expired ones are deleted hourly. Step 9 (the frontend redesign) is under way: its direction is chosen (map first), and the brand colors, font, logo files, header, map colors and the new dashboard are in.

| Step | | Status |
| --- | --- | --- |
| 1 | Monorepo | ✅ Done |
| 2 | Shared contract (zod schemas) | ✅ Done |
| 3 | Backend and web app scaffold | ✅ Done |
| 4 | Auth | ✅ Done |
| 5 | Port existing features | ✅ Done |
| 6 | Friends, sharing and notifications | ✅ Done |
| 7 | Dashboard, activity and admin | ✅ Done |
| 8 | Demo mode | ✅ Done |
| 9 | Frontend redesign | ⬜ |
| 10 | Offline mode | ⬜ |
| 11 | Launch | ⬜ |
| 12 | Payments (when charging starts) | ⬜ |

## 1. Monorepo ✅

- [x] Rename the v1 repo to `where-was-that-v1` (outside this repo)
- [x] Pin Node 24; DESIGN.md terms and hosting cleanup ([#2](https://github.com/michaelkaffel/where-was-that/pull/2))
- [x] pnpm workspaces (`@wwt/api`, `@wwt/web`, `@wwt/shared`), TypeScript, ESLint, Prettier ([#3](https://github.com/michaelkaffel/where-was-that/pull/3))
- [x] CI: typecheck, lint, format check ([#4](https://github.com/michaelkaffel/where-was-that/pull/4))
- [x] `main` ruleset: PR and passing CI required, no bypass (GitHub settings)

## 2. Shared contract (zod schemas) ✅

- [x] Vitest in the workspace and CI ([#6](https://github.com/michaelkaffel/where-was-that/pull/6))
- [x] Foundations: zod, UUIDv7 ids, timestamps, lat/lng; the plan limits module (free and paid) ([#7](https://github.com/michaelkaffel/where-was-that/pull/7))
- [x] Categories, places and notes, including device-made ids and capture time for offline sync ([#8](https://github.com/michaelkaffel/where-was-that/pull/8))
- [x] Friends, sharing (view only, saved copies) and invites ([#9](https://github.com/michaelkaffel/where-was-that/pull/9))
- [x] Users: avatars in the user summary, profile edits and account deletion ([#11](https://github.com/michaelkaffel/where-was-that/pull/11))
- [x] Activity events and notifications, with cursor paging ([#12](https://github.com/michaelkaffel/where-was-that/pull/12))

## 3. Backend and web app scaffold ✅

- [x] Hono app on Workers, serving `/api/*` ([#13](https://github.com/michaelkaffel/where-was-that/pull/13))
- [x] Toolchain: the `cf` CLI and Cloudflare's Vite plugin, replacing wrangler ([#15](https://github.com/michaelkaffel/where-was-that/pull/15))
- [x] React + Vite app, served by the same Worker as static assets ([#16](https://github.com/michaelkaffel/where-was-that/pull/16))
- [x] Drizzle with D1 migrations: the app's tables, and their rules tested against a local D1 ([#18](https://github.com/michaelkaffel/where-was-that/pull/18))
- [x] Staging and production environments, each with its own D1 database ([#24](https://github.com/michaelkaffel/where-was-that/pull/24))
- [x] API tests with Vitest in the Workers runtime, against a local D1 ([#18](https://github.com/michaelkaffel/where-was-that/pull/18))
- [x] SQL injection guards: lint rules, a literal-text LIKE helper, and hostile-input tests ([#19](https://github.com/michaelkaffel/where-was-that/pull/19))
- [x] Request hardening: security headers and CSP, same-origin writes, body size limit, XSS lint rules ([#20](https://github.com/michaelkaffel/where-was-that/pull/20))
- [x] Supply chain: Dependabot, `pnpm audit` in CI, pnpm release-age and trust policies ([#21](https://github.com/michaelkaffel/where-was-that/pull/21))
- [x] Playwright end-to-end: Chrome and iPhone WebKit against a production build, smoke tests in CI; v1's journey is ported with the features ([#25](https://github.com/michaelkaffel/where-was-that/pull/25))
- [x] Error tracking (API and browser) and Workers Logs: Workers Issues, with browser errors reported through `/api/client-errors` ([#26](https://github.com/michaelkaffel/where-was-that/pull/26))
- [x] Continuous deploy of `main` to staging at `beta.where-was-that.com`, migrating first; on the first deploy, check that the Worker's source maps are uploaded ([#27](https://github.com/michaelkaffel/where-was-that/pull/27))
- [x] CI: preview deploy per PR, pinned `cf`, on a preview D1 database shared by all previews; the preview (not the database) is deleted when the PR closes ([#28](https://github.com/michaelkaffel/where-was-that/pull/28))
- [x] Preview cleanup resets the preview database only when it has a migration `main` doesn't, so a preview account lasts between PRs ([#36](https://github.com/michaelkaffel/where-was-that/pull/36))

## 4. Auth ✅

- [x] Better Auth with D1 sessions in an httpOnly `__Host-` cookie; PBKDF2 (600k iterations) as the custom hash; Workers paid plan; usernames chosen at sign-up or made from the email ([#30](https://github.com/michaelkaffel/where-was-that/pull/30))
- [x] Google login with PKCE, with v2's own OAuth client ([#33](https://github.com/michaelkaffel/where-was-that/pull/33))
- [x] Email verification (required before sign-in) and password reset through Resend ([#32](https://github.com/michaelkaffel/where-was-that/pull/32))
- [x] Rate limits on login, signup and password reset, and on `/api/client-errors` ([#31](https://github.com/michaelkaffel/where-was-that/pull/31))
- [x] Plan and admin fields (`plan`, `is_admin`, `is_demo`, `demo_expires_at`, `is_system`) declared with `input: false`, with a test that users can't set them ([#30](https://github.com/michaelkaffel/where-was-that/pull/30))
- [x] Sign-up, sign-in, check-your-email, forgot-password and reset-password pages in the web app, with design tokens for light and dark mode and React Router ([#34](https://github.com/michaelkaffel/where-was-that/pull/34))
- [x] Account settings API: display name and username edits, email change approved by the current address, change password, link and unlink Google, delete account with a recent sign-in (5 minutes) or the password ([#35](https://github.com/michaelkaffel/where-was-that/pull/35))
- [x] Account settings page, ported from v1 (change password, delete account) and extended: display name, username, email, Google link; deleting is immediate, after signing in again ([#37](https://github.com/michaelkaffel/where-was-that/pull/37))

## 5. Port existing features ✅

- [x] TanStack Query in the web app for API data, with the first feature that reads it (DESIGN.md, Frontend state) ([#42](https://github.com/michaelkaffel/where-was-that/pull/42))
- [x] Custom categories API, with the three defaults created at signup, and `requireCanAdd`, the one plan-limit check ([#40](https://github.com/michaelkaffel/where-was-that/pull/40))
- [x] Custom categories in the web app: the category page at `/categories/:id`, adding, renaming and deleting, with the first signed-in end-to-end test ([#42](https://github.com/michaelkaffel/where-was-that/pull/42))
- [x] End-to-end: v1's journey (sign up, log in, add a place with a photo, delete it, delete the account), in one test ([#52](https://github.com/michaelkaffel/where-was-that/pull/52))
- [x] Places and notes API: safe retries of device-made ids, favorites, and the place limit through `requireCanAdd` (DESIGN.md, Places and notes) ([#43](https://github.com/michaelkaffel/where-was-that/pull/43))
- [x] The basic map, brought forward from step 10: North and Central America's tiles from R2 through the Worker, and the user's places pinned on the home page (DESIGN.md, Maps) ([#44](https://github.com/michaelkaffel/where-was-that/pull/44))
- [x] Adding places in the web app: the place form at `/places/new`, with a map pin, and places on the category pages ([#45](https://github.com/michaelkaffel/where-was-that/pull/45))
- [x] Category colors: 16, given out automatically or chosen, on the map's pins and beside category names ([#46](https://github.com/michaelkaffel/where-was-that/pull/46))
- [x] The place page: its details and notes, editing, deleting and favorites, linked from the lists and from a card on each map pin ([#47](https://github.com/michaelkaffel/where-was-that/pull/47))
- [x] Images: one photo per place, compressed in the browser (display and thumbnail) and stored on R2 through the API, seen only by those who may see the place ([#48](https://github.com/michaelkaffel/where-was-that/pull/48))
- [x] Avatars: initials by default; an uploaded photo, cropped square, on R2; shown in settings and the header ([#49](https://github.com/michaelkaffel/where-was-that/pull/49))
- [x] Address search on the place form, through Geoapify, and the address for "Use my location" (DESIGN.md, Places and notes) ([#50](https://github.com/michaelkaffel/where-was-that/pull/50))
- [x] Favorites: a filter for the lists and the map, kept in the URL (DESIGN.md, Frontend state), in place of v1's favorites list ([#51](https://github.com/michaelkaffel/where-was-that/pull/51))

## 6. Friends, sharing and notifications ✅

- [x] Friend requests by username or email, accept, decline, cancel, unfriend, block and unblock, on the friends page (DESIGN.md, Friends and sharing) ([#53](https://github.com/michaelkaffel/where-was-that/pull/53))
- [x] Invite links, each for one person, which make friends at once (DESIGN.md, Friends and sharing) ([#54](https://github.com/michaelkaffel/where-was-that/pull/54))
- [x] In-app notifications for friend requests and new friends: a bell with the unread count, and a page (DESIGN.md, Friends and sharing) ([#55](https://github.com/michaelkaffel/where-was-that/pull/55))
- [x] View-only sharing with chosen friends, notes included or not, and "Shared with me" (DESIGN.md, Friends and sharing) ([#56](https://github.com/michaelkaffel/where-was-that/pull/56))
- [x] Friends' places on the map: All, Mine or Shared with me on the main map, and a map on "Shared with me" with a switch for each friend ([#57](https://github.com/michaelkaffel/where-was-that/pull/57))
- [x] Saved copies of friends' places, with their own photo and without the notes (DESIGN.md, Friends and sharing) ([#58](https://github.com/michaelkaffel/where-was-that/pull/58))
- [x] The welcome friend: a system account for Michael, friended and sharing its places at signup, seeded from the repository on each deploy (DESIGN.md, Friends and sharing) ([#59](https://github.com/michaelkaffel/where-was-that/pull/59))

## 7. Dashboard, activity and admin ✅

- [x] Dashboard panes: recent places, quick links, friends, activity ([#61](https://github.com/michaelkaffel/where-was-that/pull/61))
- [x] Activity feed (All, Mine, Friends), on the home page under the map ([#60](https://github.com/michaelkaffel/where-was-that/pull/60))
- [x] Admin panel: accounts, plans and deleting, with admins made by a command (DESIGN.md, Admin panel) ([#63](https://github.com/michaelkaffel/where-was-that/pull/63))
- [x] Admin panel: password resets, and accounts in rows with the actions at the end (DESIGN.md, Admin panel) ([#64](https://github.com/michaelkaffel/where-was-that/pull/64))

## 8. Demo mode ✅

- [x] Seed data, sample photos under `seed/`, and demo friends (DESIGN.md, Demo mode) ([#65](https://github.com/michaelkaffel/where-was-that/pull/65))
- [x] Per-visitor demo accounts, walled off from real users; Turnstile and per-IP rate limit (DESIGN.md, Demo mode) ([#67](https://github.com/michaelkaffel/where-was-that/pull/67))
- [x] Hourly cleanup job (rows and uploaded photos) (DESIGN.md, Demo mode) ([#68](https://github.com/michaelkaffel/where-was-that/pull/68))
- [x] Convert a demo into a real account, by email or with Google (DESIGN.md, Demo mode) ([#69](https://github.com/michaelkaffel/where-was-that/pull/69))

## 9. Frontend redesign

- [x] Dashboard panes: one height whatever is in them, on a shaded background, and on a phone each opens and closes (DESIGN.md, Dashboard) ([#70](https://github.com/michaelkaffel/where-was-that/pull/70))
- [x] Notifications dropdown: hovering the bell opens it on a computer; clicking still goes to the page (DESIGN.md, Friends and sharing) ([#71](https://github.com/michaelkaffel/where-was-that/pull/71))
- [x] Brand tokens for light and dark mode, with a contrast test, and the self-hosted font (DESIGN.md, Brand kit) ([#72](https://github.com/michaelkaffel/where-was-that/pull/72))
- [x] Keep less about sign-ins: ended ones are deleted hourly, and Google's tokens and photo link aren't saved (DESIGN.md, Authentication) ([#75](https://github.com/michaelkaffel/where-was-that/pull/75))
- [x] Logo set: the sunset pin and the round badge as SVGs, icons, usage guide (docs/brand) ([#76](https://github.com/michaelkaffel/where-was-that/pull/76))
- [x] Shared header with an account menu, which stays at the top, and its phone layout (DESIGN.md, Brand kit) ([#78](https://github.com/michaelkaffel/where-was-that/pull/78))
- [x] Map colors to match the brand, light and dark (DESIGN.md, Maps) ([#79](https://github.com/michaelkaffel/where-was-that/pull/79))
- [x] Dashboard: the map fills the screen, with places, friends and activity in a side panel, and a header that floats until the page scrolls (DESIGN.md, Dashboard) ([#80](https://github.com/michaelkaffel/where-was-that/pull/80))
- [x] Category toggles on the dashboard, with an All shortcut, and adding and editing categories in the panel (DESIGN.md, Dashboard) ([#81](https://github.com/michaelkaffel/where-was-that/pull/81))
- [x] Remove the category pages, pointing their links at the dashboard ([#82](https://github.com/michaelkaffel/where-was-that/pull/82))
- [x] Place page: the photo leads, and swaps with the map, on friends' places too (DESIGN.md, Places and notes) ([#83](https://github.com/michaelkaffel/where-was-that/pull/83))
- [x] Buttons and fields: the mockups' filled, squarer style in place of rounded outlines, on every page (DESIGN.md, Brand kit) ([#84](https://github.com/michaelkaffel/where-was-that/pull/84))
- [x] Landing page for signed-out visitors, with the footer and the "Where was that web designer?" section (DESIGN.md, Brand kit) ([#85](https://github.com/michaelkaffel/where-was-that/pull/85))
- [x] Privacy and accessibility policies: a page and a pop-up, and the 18-or-older line on sign-up ([#86](https://github.com/michaelkaffel/where-was-that/pull/86))
- [x] The demo banner's link to Down By The River Development ([#87](https://github.com/michaelkaffel/where-was-that/pull/87))
- [ ] Upgrade prompts at the plan limits

## 10. Offline mode

- [ ] Installable PWA with a cached app shell
- [ ] IndexedDB outbox (Dexie) for places and notes
- [ ] Sync, including the plan-limit hold
- [ ] Downloadable map areas, from the map file step 5 put on R2

## 11. Launch

- [ ] Read the policy through against the app, update its date, and put `/privacy` on Google's consent screen
- [ ] Add a `dev` branch with `main`'s ruleset: `dev` deploys staging to `beta.where-was-that.com`, `main` deploys production; Dependabot targets `dev`
- [ ] Point `where-was-that.com` at v2's production Worker
- [ ] Seed the welcome friend in production (`db:seed:production`) after its migrations and before anyone signs up, and on each deploy from CI
- [ ] Make production's Turnstile widget: its site key in `apps/web/src/demo/turnstile.ts`, its secret key on the Worker (DESIGN.md, Demo mode)
- [ ] Put the launch date on the privacy and accessibility policies, after a lawyer's look, and the privacy page's address on the Google consent screen
- [ ] Terms of use, agreed to at sign-up: no explicit photos, and breaking the rules can end an account (DESIGN.md, Terms of use; open questions there first)
- [ ] Make Michael's production account an admin (`admin:production`), once it exists
- [ ] Put `beta.where-was-that.com`, and the staging Worker's preview URLs, behind Cloudflare Access
- [ ] Retire Firebase, the Cloud Function, Atlas, GCS and the `api-proxy` Worker
- [ ] Archive the `where-was-that-v1` repo; consolidate the Google Cloud projects

## 12. Payments (when charging starts)

- [ ] Stripe Checkout, Customer Portal and webhooks that set the plan: signature checked over the raw body, exempt only from the same-origin check, handlers that set state (DESIGN.md, Plans and payments)
- [ ] Decide how comped plans work (DESIGN.md, Deferred decisions)
- [ ] Pricing, terms, refunds and sales tax

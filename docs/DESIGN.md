# Where Was That v2: design

Exported 2026-12-14 from the Claude Doc "Where Was That: redesign exploration" (https://claude.ai/artifact/5MooTguCpP3Mnxm2tmh9q1), where the decisions were worked out. **From here on, this file is the source of truth:** change it through PRs, alongside the code it describes. The Claude Doc is the historical record of how the decisions were reached and is no longer updated.

The sections on cost, backend language and architecture options record the comparison that led to the chosen stack; the **Decisions** table near the end is the authoritative summary.

**Terms used here:** *v1* is the current live app (MERN, repo `where-was-that-v1`), which this rebuild replaces. *v2* is this rebuild. *At launch* means what v2 ships with when it replaces v1; *after launch* marks features deliberately deferred.

## Goals and constraints

The redesign turns a first-course capstone into a demo of how Michael builds a complex web app now: social features, a real data model, and production-grade backend and DevOps. It has to run comfortably for a few hundred users before a paid tier exists, so cost at low traffic matters more than cost at scale. The stack is chosen to make the best product, not to show off a particular language.

- **Keep:** places (campsite, hike, overlook) with photos, notes, map pins and favorites; local and Google login.
- **Add:** friends (request, accept, remove), sharing chosen places with chosen friends, custom categories, adding places offline with sync, and a redesigned personal dashboard.
- **Revisit:** backend language (JavaScript or Python), database (MongoDB or something relational), and styling (Bootstrap is out).
- **Scale target:** about 200 users on near-free infrastructure, with a clear path to a paid tier later.
- **Constraint:** solo developer, one PR per change, CI-gated, so the stack should keep operations simple.

## Does a JavaScript stack cost less to run?

Mostly no. At 200 users, the language barely moves the bill. What sets the cost is the hosting model (scale-to-zero or always-on) and the managed database. A Node or a Python backend on the same platform will both sit at or near $0.

Node does have some real advantages, but they are small at this scale:

| Factor | Node / TypeScript | Python (FastAPI) | Matters at 200 users? |
| --- | --- | --- | --- |
| Memory per instance | Lower, about 50 to 100 MB idle | Higher, about 80 to 150 MB with SQLAlchemy and Pydantic loaded | No. The smallest Cloud Run instance covers both |
| Cold start | Faster with a small dependency tree | Slower with heavy imports; tunable | A little. Both are under about 2 s on Cloud Run |
| Concurrency in one process | Event loop, async by default | Async with FastAPI and uvicorn, comparable for I/O-bound work | No. This app waits on the DB and storage, not the CPU |
| Edge runtimes (Cloudflare Workers) | First-class | Python Workers exist but are limited | Only if the API itself moves to Workers |
| Image processing | Sharp (libvips) | pyvips (same libvips) or Pillow | No. Same engine underneath |

The one place JavaScript is clearly cheaper is edge hosting. Running the API on Cloudflare Workers is cheaper and has no cold starts, but only for JS or TS. The current Cloudflare plan already keeps the API off Workers because of Sharp, so that edge does not apply here.

> **Superseded:** this paragraph was written when v1's API ran on Cloud Functions and resized images on the server with Sharp. The chosen design compresses images in the browser, so Sharp is no longer a constraint and the API moves to Workers after all (see Architecture options).

Figures above are approximate, from general experience rather than a benchmark of this app.

## Backend language: TypeScript or Python

Both are good choices. Since cost doesn't decide it, the deciding question is what the portfolio should show. A Python backend with a TypeScript React frontend shows range. An all-TypeScript stack shows depth and shared types.

|  | TypeScript (Node, e.g. Fastify or Hono, with Drizzle or Prisma) | Python (FastAPI, SQLAlchemy 2, Alembic, Pydantic) |
| --- | --- | --- |
| Portfolio signal | One language, end-to-end types | A second backend language, the most common pairing in backend and data roles |
| Shared types with React | Direct: shared zod schemas | Generated: FastAPI's OpenAPI spec feeds a typed TS client (openapi-typescript) |
| API docs | Added by hand or with a plugin | Interactive /docs for free, which is a strong demo |
| Migrations | Drizzle Kit or Prisma Migrate | Alembic, mature and explicit |
| Testing | Vitest plus supertest | pytest plus httpx, with a throwaway Postgres in CI |
| Reuse from today | High: auth logic, Sharp pipeline, Express habits | Low: rewrite, but the app is small |
| Fits the new course | No | Yes, directly |

Either way, the rewrite should drop Cloud Functions for Cloud Run (a container). That removes the `restoreRawBody` and pre-parsed-body workarounds, which only exist because of Cloud Functions.

> **Superseded:** this assumed the backend stayed on Google Cloud. The chosen stack (option 3) runs the API on Cloudflare Workers instead, which removes the same workarounds.

## Database: relational over MongoDB

Move to a relational database: D1 under the chosen option 3, or Postgres under option 1. MongoDB is robust and would handle 200 users easily, so robustness isn't the issue. The issue is fit: friends and sharing are relationships between users and places, and "what can I see" becomes a join on every request. A relational database enforces those rules itself.

What the new features need from the database:

- **Integrity:** foreign keys and unique constraints stop duplicate friendships and shares that point to deleted places. Today the cascade deletes are hand-written Mongoose hooks.
- **Visibility queries:** "my places plus places shared with me" is one indexed query. On D1 the API applies that rule in every query, since D1 has no row-level security.
- **Dashboard aggregates:** counts by type, recent activity from friends, and places by month are plain `GROUP BY` queries.
- **Geospatial:** on D1, "places near me" is a lat/lng box query refined in code, which is fine at this scale. PostGIS (option 1) would do it properly if geo search becomes central.
- **Search:** a `tsvector` column replaces the Mongo text index under Postgres; on D1, SQLite's FTS5 does the same job.
- **Notes:** become a normal child table, so they can later show the author when friends can comment on shared places.

Draft schema:

| Table | Key columns | Notes |
| --- | --- | --- |
| users | id, email (unique, lowercase), email\_verified, image (nullable), username (unique, lowercase), display\_name, avatar\_key (nullable), is\_admin, plan (free, paid), is\_demo, demo\_expires\_at (nullable), is\_system, created\_at, updated\_at; managed by Better Auth, whose session, account and verification tables hold sessions, passwords and Google links | Fresh start: no existing users or data are migrated. is\_system marks the welcome friend's account (see Friends and sharing). email\_verified, image and updated\_at are columns Better Auth requires (its `name` maps to display\_name); image holds its profile photo URL, such as Google's, and the app shows avatar\_key. demo\_expires\_at is set exactly when is\_demo is |
| categories | id, owner\_id → users, name, color, is\_default, sort\_order, created\_at | UNIQUE(owner\_id, lower(name)); Campsites, Hikes and Overlooks created at signup with is\_default set. All are renamable; defaults can't be deleted |
| places | id, owner\_id → users, category\_id → categories, title, description (may be empty), lat, lng, address\_text (nullable), visited\_on, image\_key (nullable: the photo is optional), is\_sample, copied\_from\_place\_id → places (nullable), captured\_at, created\_at | The id is made on the device (UUIDv7); captured\_at is the device's capture time and created\_at the server's receive time. Every place has a pin. Index on (lat, lng) for nearby box queries; index on (owner\_id, category\_id). copied\_from\_place\_id marks a saved copy of a friend's place and is set to null if the original is deleted |
| place\_favorites | user\_id, place\_id, PK(user\_id, place\_id) | Per user, so a friend can favorite a place shared with them |
| notes | id, place\_id → places, author\_id → users, body, captured\_at, created\_at | Id and captured\_at as for places, since notes can be added offline. ON DELETE CASCADE from places; only the owner writes notes at launch |
| friendships | user\_low\_id, user\_high\_id, requested\_by, status (accepted, blocked), created\_at, accepted\_at | CHECK user\_low\_id < user\_high\_id makes each pair unique regardless of direction. requested\_by is one of the pair: who asked to be friends, or who blocked. accepted\_at is set exactly when the status is accepted |
| friend\_requests | id, sender\_id → users, sent\_to, recipient\_id → users (nullable), created\_at, declined\_at, cancelled\_at (nullable) | Unanswered requests. sent\_to is the username or email as typed, all the sender is shown; recipient\_id is who it reaches, null when nobody does (see Friends and sharing). UNIQUE(sender\_id, sent\_to) while not cancelled. ON DELETE SET NULL for the recipient, so a deleted account doesn't show |
| place\_shares | place\_id, shared\_with\_user\_id, include\_notes, shared\_at | PK(place\_id, shared\_with\_user\_id); view only at launch, so no permission column yet; rows deleted when the friendship ends |
| activity\_events | id, actor\_id → users, type (place\_added, place\_shared, friend\_accepted), place\_id → places (nullable), friend\_id → users (nullable), created\_at | Feeds the dashboard activity pane; index on (actor\_id, created\_at DESC). place\_id is set for place events and friend\_id for friend\_accepted. A friend's events show only for places shared with you; friend\_accepted shows only in the two friends' own feeds, since friend lists are private, and is deleted when the friendship ends. ON DELETE CASCADE from places |
| notifications | id, user\_id → users, type (friend\_request, friend\_accepted, place\_shared), actor\_id → users, place\_id → places (nullable), read\_at (nullable), created\_at | In-app only; ON DELETE CASCADE from places; index on (user\_id, read\_at, created\_at DESC) for the unread badge |
| invites | token\_hash, inviter\_id → users, created\_at, expires\_at, used\_by → users (nullable), used\_at | Personal invite links, each for one person; only the token's hash is stored; accepting one makes the two friends |

On D1 (option 3), the schema keeps its tables with three changes. Location becomes `lat` and `lng` columns with an index, in place of a PostGIS point. Enum columns become text with CHECK constraints, whose values come from the shared zod enums. Multi-step writes such as unfriending use D1's atomic `batch()`.

**Two D1 limits to know:** a query takes at most 100 bound values, so a list of ids from a request is capped at 50; and `batch()` answers rows keyed by column name, so a select that joins tables with columns of the same name can't go in one. `Promise.all` does for reads.

The schema is `apps/api/src/db/schema.ts`; drizzle-kit generates plain SQL migrations into `apps/api/migrations`, and `cf d1 migrations apply` runs them. D1 enforces foreign keys. Ones that don't cascade use NO ACTION, which is checked at the end of each statement: deleting a user removes their categories and the places in them in one cascade, while a category that still has places can't be deleted on its own. Tests in the Workers runtime check every CHECK, unique index and cascade against a local D1.

**SQL safety.** No SQL is ever built from text a user sent. Every request body and query string is parsed with the shared zod schemas first, and every query goes through Drizzle, which sends values as bound parameters.

- **Lint rules** (in `apps/api`) fail on the ways around that: `sql.raw()`, `sql.identifier()`, D1's `prepare()` and `exec()` on the binding, and Drizzle's `$client`. The one exception is `isOneOf` in `src/db/columns.ts`, which inlines the shared enum values into CHECK constraints (DDL takes no parameters), rejects anything but `a-z` and `_`, and carries a commented lint exception.
- **Values in SQL fragments** go through `sql` templates, whose interpolations are parameters, never string concatenation.
- **Sort orders and other user-chosen columns** are a zod enum mapped to schema columns, never a string from the request.
- **Text search with LIKE** uses `containsText` (`src/db/search.ts`), which escapes `%`, `_` and the escape character, so the user's text matches only literally.
- **Full-text search** (FTS5, when added) quotes the user's text as a phrase: MATCH has a query syntax of its own.
- **Tests** store hostile strings (quotes, comment markers, statement separators, NUL, Unicode quotes) in every text column and check that they come back unchanged, match only as values, and leave the tables intact.

Sharing decisions:

- Share only with individual friends. (groups may come after launch)
- Unfriending should revoke existing shares. Yes

## Custom categories

Users can add their own categories beyond campsites, hikes and overlooks, rename or recolor any of them after creation, and each category keeps its own page.

- Every user starts with Campsites, Hikes and Overlooks as ordinary category rows, so the defaults can be renamed like any other, but never deleted. A custom category can be deleted only when it has no places. Otherwise the API answers 409 Conflict, and the UI asks the user to move or delete its places first.
- There are no category pages (removed 2026-12-28; v1 had three). The dashboard's toggles show any one category on the map and in the list, and its panel adds, renames, recolors and deletes them (see Dashboard). Addresses hold a category's id, so a rename never breaks one.
- The place form's category picker lists the user's own categories, with an inline "New category" option.
- Places shared by a friend don't belong to any of your categories, so they show in a separate "Shared with me" view.
- **Each category has a color,** worn by its pins on the map and by a dot beside its name, which serves as the map's legend. A new category starts with the first color the user isn't using yet. Campsites, Hikes and Overlooks keep v1's orange, green and blue.
  - *Sixteen colors* (`CATEGORY_COLORS` in `packages/shared`), most distinct first, chosen 2026-12-23 by measured difference (CIEDE2000, normal and red-green color-blind vision). Every pair in the 16 stays distinct; a 17th matched one already there. After 16 they repeat evenly, and a pin's label names its category, so color is never the only clue.
  - *A name is stored, not a shade,* so the redesign can change the shades (`tokens.css`) without touching anyone's data. Pins are outlined, dark on the light map and white on the dark one, so every color shows on both.
  - *No CHECK on the column:* SQLite would have to rebuild the table, which places refer to, each time the list grows. Only the API sets it.
  - *People can choose it* from the 16 when adding a category, in the place form too, and change it later, defaults included. The picker starts on the next unused color, and two categories may share one. Color belongs to the category, not the place, so the dots stay a reliable legend.
- **Creating the defaults:** Better Auth's after-create hook adds them when the account is made. The user row is already saved by then, so a failure there is logged rather than failing the sign-up, and `GET /categories` creates them for any user who has none. That also covers accounts made before this feature, so no backfill migration was needed.

**API endpoints**, all for the signed-in user's own categories. Another user's category answers 404, like one that doesn't exist.

| Endpoint | Purpose | Refusals |
| --- | --- | --- |
| `GET /categories` | All of them, in display order | |
| `POST /categories` | Add a custom category, after the others, in a chosen color or the next unused one | 403 `plan_limit`; 409 `category_name_taken` |
| `PATCH /categories/:id` | Change any category's name or color, defaults included | 409 `category_name_taken` |
| `DELETE /categories/:id` | Delete an empty custom category | 409 `category_not_empty` or `category_is_default` |

Names are compared ignoring case for A to Z only, which is what SQLite's `lower()` does: "Lakes" and "LAKES" clash, "Étangs" and "étangs" don't.

## Places and notes

The owner's side of places. What a friend sees is under Friends and sharing.

| Endpoint | Purpose | Refusals |
| --- | --- | --- |
| `GET /places` | All of the user's places, the latest added first | |
| `POST /places` | Add a place, with its device-made id | 403 `plan_limit`; 404 `category_not_found`; 409 `id_taken` |
| `GET /places/:id` | One place | |
| `PATCH /places/:id` | Change any of its fields | 404 `category_not_found` |
| `DELETE /places/:id` | Delete it, with its notes, favorites, shares and events | |
| `PUT /places/:id/favorite` | Star or unstar it | |
| `GET /places/:placeId/notes` | Its notes, the latest written first | |
| `POST /places/:placeId/notes` | Add a note, with its device-made id | 409 `id_taken` |
| `PATCH`, `DELETE /places/:placeId/notes/:id` | Edit or delete a note | |

Another user's place or note answers 404, like one that doesn't exist.

- **Retries are safe.** Posting an id the user has already saved answers 200 with what was saved the first time, and adds nothing. For places this is checked before the plan limit, so a retried sync isn't refused by the limit its own place reached. An id that belongs to anyone else's row is a 409.
- **A place goes only in the user's own category.** The API checks this, since the foreign key alone would accept anyone's.
- **A place and its `place_added` event** are written in one `batch()`, so the activity feed (build step 7) has its history from the start.
- **Photos have their own routes,** under `/places/:id/photo` (Image optimization), so creating or editing a place never takes an `imageKey` from the browser.
- **One list, not pages.** The web app needs every place for the map, and filters and sorts the cached list itself. A free account has at most 50. Revisit if a paid account's list gets slow to load.

**The place form** is a page, `/places/new`, opened from the dashboard. With only one category turned on, it starts on that one (`?category=`), and cancelling goes back to it. Saving ends on the dashboard with the new place picked and every category on, so it can't be hidden by a filter.

- **The pin has one value, its coordinates as text,** set three ways: tapping the map, "Use my location", or typing or pasting "44.42, -121.8". Typing is also how keyboards, screen readers, devices without WebGL and places beyond the map's coverage set a pin. Tapping doesn't move the map; the other two do.
- **"New category…"** in the picker asks for a name, and saving adds the category first, then the place. If only the place fails, the category stays and is chosen for the next try.
- **Retrying keeps the same id,** so a place is never saved twice. If an earlier try was saved but its answer was lost, the API answers with that first version, and the web app sends anything corrected since as an edit.
- **Required:** title, category, pin and date (today to start with). v1 also required a location name, description and photo; these are optional, so logging a place stays quick.
- **The photo uploads after the place is saved,** since it belongs to one. If only the photo fails, the form says so and stays open, and saving again retries both safely.

**Address search** (built 2026-12-24) is a search box above the pin on the place form. Matches appear while typing, and choosing one sets the pin and the address, which can still be changed. "Use my location" also fills in the address there, but never over one that was typed.

- **Geoapify** is the geocoder. Its free plan allows commercial use and 3,000 requests a day, and, what decided it, its terms let us keep results for good as long as it's credited, and every place keeps its address and pin. LocationIQ wasn't clear on keeping results, Stadia Maps charges $80 a month for it, Mapbox charges more per lookup, and Google forbids showing results on another company's map. The form credits Geoapify; the map credits OpenStreetMap, whose data it searches.
- **Two endpoints, merged.** Checked against real trailheads, campgrounds and parks: its `autocomplete` buries Crater Lake, Angels Landing and Havasu Falls under streets named for them, and its `search` misses unfinished words. The API asks both at once and ranks by how well known each place is, with streets last unless a house number was typed. Known gaps: "Yosemite" alone doesn't suggest the park ("Yosemite Nat" does), and an unknown house number gives its neighbors.
- **Through the API** (`GET /api/addresses/search?q=` and `/api/addresses/at?lat=&lng=`, signed in only), so the key (`GEOAPIFY_API_KEY`) stays on the server. Geoapify gets the text or the point, and nothing about who asked. The key is in the address of each call, so a failure logs only the endpoint and status.
- **Sparing the allowance:** a search is two requests, sent once typing pauses, and answers are kept while the page is open. Each user gets 40 lookups a minute. The daily limit is soft: Geoapify asks heavy users to upgrade.
- **Out on a trail** the nearest address can be a mile away, so past 150 m only the county and state are filled in.
- **If it's down,** the form says so, and tapping the map or typing coordinates still works.

**The favorites filter** (built 2026-12-24) is a "Favorites only" button on the home map and on each category's list, in place of v1's Favorites tabs. It's kept in the address (`?favorites=1`), so it survives a reload and Back undoes it, and it applies to the page it's on: opening a category starts with everything. It filters the cached list, with no request. The map zooms to the pins that are left, and with no favorites the page says how to add one.

**The place page,** `/places/:id`, opens from the dashboard's list or map, where clicking a pin shows a card with the place's photo, name, category and a link (as v1 did, so a stray tap doesn't leave the map). It reads the place from the cached list, so there's no separate request, and loads its notes. Its photo fills the screen, with a small map in the corner that trades places with it; tapping the photo shows it uncropped. They're the same photo and map throughout, only resized, so nothing loads again and the map stays where it was moved to. Without a photo the map has the whole space, and "Add a photo" saves one as soon as it's chosen. A friend's place looks the same, without what only its owner can do (`apps/web/src/places/PlaceLayout.tsx`). Under Location, a link opens the point in Google Maps for directions, as in v1; nothing is sent to Google until it's clicked. Editing happens in place, with the same form as adding. Starring shows at once and is undone if it fails. Deleting asks first, then goes to the dashboard. The notes come before the form that adds one. Notes keep one id while retrying, as places do, and show when they were written on the device.

## Maps

Decided 2026-12-22: our own copy of the map, covering North and Central America at full detail (zoom 0 to 15). A hosted map API, like the public tile server v1 uses, would do for showing pins, but not for the downloadable areas planned for launch. The basic map came forward from build step 10 to step 5, since adding a place means dropping a pin; downloadable areas stay in step 10.

- **Coverage** is `apps/web/map/coverage.geojson`: from Panama to the Arctic, with the Caribbean, Hawaii and the Aleutians. The whole world is about 140 GB, against 36 GB. Beyond the coverage the map is blank, so a note under it says what it covers and gives an address for asking for another continent. Places can still be saved anywhere.
- **The basemap** is one Protomaps file of OpenStreetMap data, about 36 GB, in the R2 bucket `where-was-that-map`. It's public data that no environment changes, so staging, previews and production all read the same bucket.
- **Tiles** come from our own Worker at `GET /api/map/:build/:z/:x/:y`, which reads the parts it needs from the file (`pmtiles`). The build is the file's date, so a tile's address never changes meaning: tiles are cached for a year at Cloudflare's edge and in the browser, and most never reach R2. (The edge cache works on our own domains, not on previews' `workers.dev` addresses.) The route is public, like the data.
- **Updating the map, or adding a continent:** cut a new file with `pmtiles extract https://build.protomaps.com/<date>.pmtiles <date>.pmtiles --region=apps/web/map/coverage.geojson` (Protomaps keeps about a week of daily builds), upload it, then change `BASEMAP_BUILD` in `packages/shared/src/map.ts`, and delete the old file once open pages have moved on. Never replace a file under the same name, even to add coverage: browsers keep its tiles, and its blanks, for a year.
- **In the browser,** MapLibre draws the map in light or dark mode, following the device. Its code is a separate chunk (about 275 KB compressed, plus its worker), loaded only on pages with a map. A device without WebGL gets a message instead.
- **Its colors** are the brand's (2026-12-27, `apps/web/src/map/colors.ts`), in light and dark: river water, pine labels and quiet green land, so the pins are the brightest thing on it. Protomaps' own colors remain only in its small icons. Trails are drawn up to three times as wide as the library draws them until close up, since they're what people come to see. A test checks that every name can be read (4.5:1) on every kind of land.
- **The Content-Security-Policy didn't change:** MapLibre's worker, the icons (`public/map/sprites`) and the tiles all come from our own origin. Labels use the device's fonts, so there are no font files to serve.
- **The credit** to OpenStreetMap on the map is required by its license.
- **Locally and in tests** the bucket holds a small sample around Suttle Lake, Oregon (`apps/api/test/fixtures`), loaded by `pnpm --filter @wwt/web map:local`.

## Dashboard

The dashboard is the home page (`apps/web/src/dashboard`). The map fills the screen, and a panel on its left holds three tabs: places, friends and activity. On a phone the panel is a sheet that starts halfway down and slides up over the map as the page scrolls. It replaced three equal-height panes under a small map (rebuilt 2026-12-28 from the approved mockup; see Brand kit).

- **The layout** (`apps/web/src/layout`) is shared with the place page, whose photo gets more of a phone's screen than the map does. The panel sits beside the map from 44rem wide, and on a phone on its side. The header floats over the map and becomes the slim bar once the page scrolls (Brand kit, Header).
- **Places:** the categories, then the user's places, the latest added first, then the ones friends share. The list and the map always show the same places, so the category toggles change both, as do the filters over the map: All, Mine or Shared (`?show=`), and favorites (`?favorites=1`). It lists 20 at first, and more when asked.
- **Category toggles** (2026-12-28): clicking a category's name turns its places off and on. All are on to start, and All turns every one on, or off, so one category alone is two clicks. The ones that are off are kept in the address (`?off=<id>,<id>`) rather than the ones that are on, so a new category starts on. A friend's place follows the user's category of the same name; one that matches none shows only while nothing is off. With one category on, "Add a place" starts on it. A place's page links its category to the dashboard with only that one on.
- **Editing categories** is in the panel too: under the toggles, "New category" and "Edit categories" open the forms to add, rename, recolor and delete.
- **Picking a place** on the map, or in the list beside it, shows a card with its photo and a link to its page, enlarges its pin, and moves the map only if the pin is out of sight or under the card. It's kept in the address (`?place=<id>`), so coming back from the page finds it still picked. The keyboard moves to the card, and Escape returns it to the pin or row. On a phone a row opens its place directly, since the sheet may be covering the map; a pin still shows the card.
- **The open tab** is in the address too (`?tab=friends`). A tab loads when it's opened.
- **One finger moves this map.** Maps inside a page need two, so that one can scroll past; nothing scrolls past this one.
- **Friends:** requests to answer (in place), the friend list with how many places each shares, and how many sent requests are waiting. Unfriending and blocking stay on `/friends`.
- **Activity** (`apps/api/src/db/activity.ts`): a feed filtered by All, Mine or Friends, read from `activity_events`, a page at a time. The filter is kept in the address (`?activity=mine`).
  - **Mine** is what the user did: places added, places shared (without saying with whom), and friend requests and invites they accepted.
  - **Friends** is places friends shared with them, and people who accepted them. A friend *adding* a place never shows, only sharing it: one line per place, and nothing about places that aren't shared.
  - **What's gone leaves no trace:** a share that ended, a deleted place, and a friendship that ended or was blocked all drop out of the feed.
  - **Dates never come before the user joined,** since the welcome friend first shared its places earlier than that.

## Offline capture and sync

Users can add a place with no signal. It's saved on the device, with photo and GPS, and syncs when the device is back online. At launch, offline mode creates new places and adds notes. Both only add data, while edits and deletes need a connection, so there are no sync conflicts to resolve.

How it works:

1. **Installable app (PWA):** a service worker caches the app itself, so it opens with no signal. Users are prompted to add it to their home screen.
2. **Capture:** GPS works without data, so the pin is accurate offline. The photo is compressed in the browser when it's taken, along with its thumbnail, so it's stored small.
3. **Local outbox:** new places, photos and notes go into IndexedDB (through Dexie), marked as pending. A note on a place saved offline syncs after its place. The UI shows them as "Waiting to sync".
4. **Device-made ids:** each place gets its id (UUIDv7) on the device. If a sync is retried, the server sees the same id and ignores the duplicate.
5. **Sync:** when the app opens or the device comes back online, each pending place is posted, then its photo is uploaded to it. It's marked synced only after both succeed.
6. **Filled in after sync:** the street address (reverse geocoding needs network) and any activity event.

Platform constraints:

- iOS Safari has no Background Sync API, so sync runs when the app is open, not in the background.
- iOS can clear stored data for sites that aren't on the home screen and haven't been used for about 7 days. Prompting the home-screen install and calling `navigator.storage.persist()` protects pending places.
- Offline maps: users download a map area before a trip. OpenStreetMap's public tile servers don't allow bulk downloading for offline use, so the map moves from Leaflet with image tiles to MapLibre with vector tiles, served from a self-hosted Protomaps (PMTiles) file on R2. A park-sized area is a few MB, and the map can be styled in the brand colors.
- The API is designed for this from the start: `POST /places` accepts a device-made id, and records both the device's capture time and the server's receive time.

## Authentication

Auth uses Better Auth on the Hono API, with sessions stored in D1 and held in an httpOnly cookie. Nothing auth-related lives in localStorage, so a script injected into the page can't steal a session.

- **Same origin:** one Worker serves the React app and the API at `where-was-that.com/api/*`. There's no CORS to configure, and the cookie can use the `__Host-` prefix with `Secure; HttpOnly; SameSite=Lax; Path=/`. Requests that change data must also come from our own pages (see Request hardening).
- **Sessions:** a row per session in D1, lasting 30 days and renewed once a day while in use. Sessions can be revoked: logout, "sign out other devices", and automatically after a password change (a reset signs out every device; the settings page's change-password sends `revokeOtherSessions`).
  - *Ended ones are deleted hourly* (`apps/api/src/db/sign-ins.ts`, on the demo cleanup's schedule), since each holds an IP address and browser. Better Auth refuses them once expired, but deletes one only if the same browser comes back. Expired verification rows (emailed links, a Google sign-in's state) go with them. Previews have no schedule, so theirs stay until the preview database is reset.
- **Passwords:** PBKDF2-SHA256 at 600,000 iterations, with the settings stored beside each hash so they can be raised later. It plugs into Better Auth's custom hash option, because the default (scrypt) is too CPU-heavy for Workers. Needs the $5 Workers plan.
  - *In JavaScript, not Web Crypto* (decided 2026-12-20): Cloudflare refuses PBKDF2 above 100,000 iterations, in Web Crypto and `node:crypto` alike (`NotSupportedError`), though the local runtime allows it, so tests passed and the first preview failed. A throwaway Worker measured the options on the platform. `@noble/hashes` (pure JavaScript, already a Better Auth dependency, pinned exactly) computes the same standard PBKDF2 at 600k in about 0.7 to 1.2 seconds of CPU. That's paid at sign-up, sign-in and password changes only, as sessions last 30 days; the plan includes 30 million CPU-ms a month, about 30,000 hashes. The alternative, 100k through Web Crypto, is a sixth of OWASP's figure. A test checks that hashing never calls Web Crypto's PBKDF2, since only the platform would catch a switch back, and that our output matches Web Crypto's.
  - *Rate limits matter more:* each sign-in attempt costs a second of CPU, so the limits on login, signup and reset (below) also keep a flood of attempts from running up CPU time.
- **Google login:** OAuth with PKCE and a state check. A Google sign-in links to an existing account only when Google reports the email as verified. Built 2026-12-20 (`apps/api/src/auth/google.ts`):
  - *The client:* v2 has its own OAuth client in v1's Google Cloud project (`wherewasthat-auth`), sharing v1's consent screen, so v2 changes can't break v1 login. Its id and secret are Worker secrets (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`); a Worker without them has no Google login. It lists exact return addresses: `https://beta.where-was-that.com/api/auth/callback/google` and `http://localhost:5173/api/auth/callback/google` now, the apex at launch. PR previews have no Google login, since each preview has its own address.
  - *The flow:* `POST /api/auth/sign-in/social` (rate-limited like the other sign-ins) answers Google's address with a PKCE challenge (S256), a state value kept in D1, and `prompt=select_account`; scopes are `openid email profile` only. Google returns to `/api/auth/callback/google`, which needs the same browser's `__Host-wwt.state` cookie and an unused state, then exchanges the code with the PKCE verifier. Success goes to the `callbackURL` the page sent (same origin only); a failure to `/sign-in?error=…`.
  - *New accounts:* only for an email Google has verified; the account starts verified, with a username made from the email (see Usernames) and Google's name as its display name.
  - *Existing accounts with the same email:* linked when the account's email is verified (its password keeps working). An account whose email was never verified is *claimed*: it could be anyone's, and would otherwise block the address's real owner from Google sign-in, or, linked as it was, hand a squatter's password the owner's account. The claim deletes the unverified password and the name and username chosen at sign-up, then links Google and marks the email verified. Better Auth's own rule would refuse such a sign-in (`requireLocalEmailVerified`); it's turned off, and `user.validateUserInfo` does the claim instead.
  - *What's kept* (decided 2026-12-27): only Google's id for the person, which later sign-ins are matched on. Google's tokens are dropped before the account is saved (`withoutTokens`), since the app never calls Google for anyone after sign-in, and so is the link to their Google photo, since the app has its own avatars. Migration 0004 cleared the ones already saved.
  - Tests stand in for Google's token endpoint and run the whole round trip, including a missing state cookie, a replayed state, an unverified Google email, and both kinds of existing account.
- **Email (Resend):** verification at signup, and forgot-password with single-use reset tokens, stored hashed and expiring after 30 minutes. The response is identical whether or not the email has an account. Friend lookup by email matches verified addresses only. Built 2026-12-20 (`apps/api/src/email`):
  - *Verification is required* (decided 2026-12-20): sign-up starts no session and emails a link, valid for 24 hours, that verifies the address and signs the user in. An unverified account can't sign in; a sign-in with the right password sends a fresh link. Better Auth's `requireEmailVerification`.
  - *Sign-up reveals nothing:* every successful email sign-up answers `{ "status": "check_email" }` (`signUpResultSchema` in `@wwt/shared`), whether or not the email had an account. For an existing email nothing is created and nothing is sent. Better Auth's own stand-in answer for an existing email differed from a real one (its username was null), which a test caught; the API replaces the whole body instead. A username that's taken is still refused with 400, as usernames are how friends find each other.
  - *Password reset* answers the same for known and unknown emails and emails only known ones. The link opens `/api/auth/reset-password/<token>`, which sends the browser to the app's `/reset-password?token=…` page; the token works once, for 30 minutes, and the reset signs out every device.
  - *Sending:* `sendEmail` posts to Resend's REST API (no SDK) after the response, through `waitUntil`, so a response takes the same time whether or not an email went out; a failure is logged to Workers Issues. `EMAIL_DELIVERY` picks the route per environment: `resend` for staging, previews and production, `log` for local dev and tests, which write each email to the log instead (tests read the links from there).
  - *Resend account:* shared with v1, as is the verified `where-was-that.com` sending domain and the sender `Where Was That <noreply@where-was-that.com>` (`EMAIL_FROM`). v2 has its own sending-only API key (`RESEND_API_KEY`, a Worker secret), so revoking either app's key leaves the other working.
- **Auth pages** (decided and built 2026-12-20, `apps/web/src/pages`): full pages, not the modals v1 used, since emails and Google link into them, they can carry a `redirect` back to where the user was, password managers and the back button work with them, and the PWA needs a sign-in screen of its own. The layout follows Michael's decolonize-healthcare auth pages: a brand panel beside the form on wide screens and above it on phones (an unDraw illustration in brand colors joins the panel at the design step), "Continue with Google" above an "or" and the email form.
  - *Pages:* `/sign-in` (also where a failed Google sign-in lands, with `?error=`), `/sign-up` (name, username, email, password), `/check-email` (after sign-up, or a sign-in to an unverified account; a resend button that waits a minute between sends), `/verified` (where the verification link lands: home on success, an explanation on `?error=`), `/forgot-password` and `/reset-password` (new password twice; an expired or used link explains itself and offers a new one).
  - *Nothing reveals an account:* sign-in has one message for a wrong password and an unknown email, forgot-password one answer for every address (unlike decolonize-healthcare's, which told Google-only accounts apart), and the resend button the API's same answer.
  - *`redirect`* is followed only when it's a path on this site (`safeRedirect`): `https://…`, `//host`, backslashes and control characters go home instead. The email on check-your-email travels in router state, not the URL.
  - *Forms* check with the shared schemas before sending (`usernameSchema`, `emailSchema`, `displayNameSchema`, and `passwordSchema` with `PASSWORD_MIN_LENGTH` and `PASSWORD_MAX_LENGTH`, which the API's Better Auth config also uses), and map Better Auth's error codes to plain messages (`apps/web/src/auth/messages.ts`).
  - *Calls* are plain `fetch` to `/api/auth/*` (`apps/web/src/auth/api.ts`), not Better Auth's client library; who is signed in comes from `get-session` through a small context (`SessionProvider`).
  - *Not yet:* signing in with a username (email only for now; the API's `/sign-in/username` exists and is rate-limited), and keeping `redirect` across the email verification round trip (verifying goes home).
- **Rate limits** (built 2026-12-20, `apps/api/src/http/rate-limit.ts`): Workers' rate-limiting bindings, checked before Better Auth sees the request. A refused request gets 429 `rate_limited` with `Retry-After: 60`.
  - *Which endpoints:* every Better Auth endpoint that checks a password (about a second of CPU each), sends an email, or tells whether an account exists: sign-in (email, username, Google), sign-up, verify-password, change-password, reset-password, request-password-reset, send-verification-email, change-email, delete-user and is-username-available. A test posts to each listed path and fails if Better Auth doesn't serve it, so an endpoint renamed in an upgrade can't quietly lose its limit.
  - *Per caller:* 10 a minute per IP address (`cf-connecting-ip`, which Cloudflare sets) across all of them together. Cloudflare's docs advise against IP keys, since many people can share one address; before sign-in there's no other way to tell callers apart, and 10 a minute leaves room for a shared household or office.
  - *Per account:* 5 a minute per email or username named in the body, whatever its case, however many addresses the attempts come from. This stops password guessing spread across many IPs, and a flood of emails to one address. The cost: anyone can keep one account's sign-in blocked by spending its five attempts every minute. That's accepted for now; Turnstile on the sign-in form is the answer if it's ever abused.
  - *Demos:* 5 a minute per IP on `/sign-in/demo`, counted apart (see Demo mode).
  - *`/api/client-errors`:* 10 reports a minute per IP, on top of the page's own cap.
  - *Approximate:* counts are kept per Cloudflare location and sync in the background, and a spread across locations counts separately. Measured on a preview (2026-12-20): a burst of 40 attempts on one account (limit 5) let the first 15 through, then about half of the rest, 21 in all. So the limits cut a flood several-fold rather than holding it to the number configured. That's accepted for now: it's a brake on floods, and on the CPU they'd cost. A strict per-account limit would need a Durable Object (one per account, its counter in storage), the next step if guessing at one account becomes a real threat. Local tests enforce the limits exactly; only the platform is loose.
  - *Namespaces:* rate-limit namespace ids are shared by every Worker on the account, so each environment has its own block (production 1001 to 1003, staging and its previews 1101 to 1103, local 1901 to 1903).
- **Offline:** the IndexedDB outbox survives logout and an expired session, and syncs after the next login.

Better Auth owns the user, session, account and verification tables. The app's tables reference its user id.

**How it's built** (step 4's first PR, 2026-12-20; the code is in `apps/api/src/auth`):

- **Mounted at `/api/auth/*`** on the Hono app, behind the same request hardening as every route. Better Auth 1.7 in its minimal build (no Kysely), through its Drizzle adapter on D1. Its telemetry is off.
- **Tables:** Better Auth's models map to `users`, `sessions`, `accounts` and `verifications` in `apps/api/src/db/schema.ts`, with its `name` stored as `display_name`. Better Auth checks the Drizzle schema against its own on first use. Every id it makes, user ids included, is a UUIDv7 from the shared `newId`, so `userIdSchema` is the same as `idSchema`. Dates are ISO 8601 text like every other moment.
- **Cookies:** Better Auth would prefix its cookies with `__Secure-`, so we name them ourselves: `__Host-wwt.session_token` on https (beta, production and previews), with `Secure`, no `Domain` and `Path=/`. Plain http on localhost (dev, `vite preview`, tests) uses `wwt.session_token` without `Secure`, since `__Host-` requires it and WebKit refuses Secure cookies over http. The base URL is each request's own origin, which Cloudflare's routing sets, so one config serves every environment and preview URL.
- **The session token in responses:** Better Auth's JSON responses (sign-up, sign-in, get-session) include the session token, which page scripts can read. It can't sign anyone in on its own: the cookie carries it with an HMAC signature made with the secret, and the bearer plugin, which would accept a bare token, isn't used. A test holds this.
- **Usernames** (decided 2026-12-20): the email sign-up form asks for one. A sign-up without one, as from Google, gets one made from the email's local part (`Sam.K+trips@…` gives `sam.k`, then `sam.k2` and so on; `user` when too little is left), changeable in settings at any time. Better Auth's username plugin owns the column, lowercases it and checks it against the shared `usernameSchema`.
- **App-only fields:** `plan`, `is_admin`, `is_demo`, `demo_expires_at`, `is_system` and `avatar_key` are declared to Better Auth with `input: false`, as is its own `email_verified`. At sign-up a field with a default is replaced by the default, and one without (`demo_expires_at`, `avatar_key`) makes the sign-up fail; update-user refuses all of them. Tests cover each field both ways.
- **Verification tokens** are stored hashed (`storeIdentifier: 'hashed'`).
- **Rate limits:** Better Auth's own limiter is off. On Workers it counts in memory per isolate, which limits little; ours use Workers' rate-limiting bindings (see Rate limits above).
- **The secret:** `BETTER_AUTH_SECRET` signs session cookies and encrypts tokens. It is a Worker secret (`bindings.secret()` in the config), at least 32 random bytes in base64 (`openssl rand -base64 32`); the API refuses to run auth without it. Each Worker has its own (see Environments, Secrets).

## Request hardening

Defenses that don't wait for features. SQL injection is covered under Database (SQL safety).

**In place**

- **Security headers**, defined once in `packages/shared/src/security.ts`. The API sets them on every response, errors included. The web build writes them to the static assets' `_headers` file, because Cloudflare serves the app's files without running the Worker.
  - *Content-Security-Policy* for the app: scripts, styles, fonts, connections and workers only from our own origin; images also from `data:` and `blob:` (local photo previews); no plugins, no `<base>` changes, forms only to our origin, and nothing may frame the app. No `unsafe-inline` or `unsafe-eval`, and no `upgrade-insecure-requests`: everything loads from our own origin, which HSTS keeps on HTTPS, and WebKit applies that directive to `localhost` too, which left the app blank in Safari on a local preview (found by the first end-to-end run). API responses get `default-src 'none'`. The policy is loosened one directive at a time when a feature needs it, with the reason recorded here; the map and photos needed no change. Scripts and frames from `https://challenges.cloudflare.com` are allowed for Turnstile (2026-12-27), whose script must come from there and opens a frame for its check. `vite dev` runs without it, since Vite's dev server injects inline scripts; `vite preview` serves the real headers.
  - *Also:* `nosniff`, `strict-origin-when-cross-origin` referrers, HSTS for a year (no preload list until the apex moves to v2), `X-Frame-Options: DENY`, same-origin opener and resource policies, and a permissions policy that allows only the camera and geolocation, on our own pages. API responses are `Cache-Control: no-store`.
- **Same-origin writes (CSRF):** every `/api` request other than GET, HEAD and OPTIONS must carry `Sec-Fetch-Site: same-origin`, or, from a browser that doesn't send it, an `Origin` equal to ours; anything else gets 403 `cross_origin_request`. This covers every content type, JSON included; Hono's own `csrf()` checks only form types. Server-to-server callers, such as a payment webhook, will be exempted by path, each with its own signature check. Together with the `SameSite=Lax` cookie, this is the CSRF defense.
- **Body size:** `/api` reads at most 100 KB per request, checked from `Content-Length` and while streaming; larger bodies get 413 `payload_too_large`. The one exception is a place's photo upload, at about 1.6 MB for its two sizes.
- **XSS:** React escapes what it renders and refuses `javascript:` URLs. Lint in `apps/web` fails on the ways around that: `dangerouslySetInnerHTML`, `innerHTML` and `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` and `new Function`, and `javascript:` strings. The CSP is the second line.

- **Signed-in routes** go behind `requireUser` (`apps/api/src/http/require-user.ts`), which answers 401 `unauthorized` without a session and hands the route only the user's id. It doesn't renew the session: only Better Auth's own `get-session` does, since its response carries the renewed cookie.

**Rules for the steps ahead**

- **Access control** is the biggest risk, since D1 has no row-level security. Every query that reads or changes a user's data filters by owner, or by share for friends, through shared query helpers. Every route gets a test in which a second user tries to read or change the first user's data and is refused (404, so ids can't be probed).
- **Mass assignment:** routes write only the fields their zod schema parsed, never the request body itself.
- **Uploads:** the server makes every R2 key; only WebP and JPEG are accepted (never SVG, which can carry scripts), told apart by the file's own bytes, not its label; sizes are capped; photos are served with `nosniff` and their real type, only to someone who may see the place. Avatars follow the same rules.
- **Auth (step 4):** rate limits on login, signup and password reset; redirects after sign-in only to our own paths; identical responses whether or not an account exists.
- **Outbound calls:** the geocoder is called only at its fixed host, with the user's text as a query parameter, so a request can't be pointed at another address.

## Supply chain

What we install is code we run, in CI and on the Worker. The defenses:

- **pnpm policies** (`pnpm-workspace.yaml`), checked against every locked version on every install, CI's frozen installs included:
  - `minimumReleaseAge: 1440`: no version published less than a day ago, the usual window in which a hijacked release is caught and pulled. pnpm 12 defaults to a day already; setting it makes the rule strict.
  - `trustPolicy: no-downgrade`: no version published with weaker provenance than the same package's earlier releases, as when a release skips the maintainers' signed CI.
  - pnpm 12's defaults: `blockExoticSubdeps` (only our own direct dependencies may come from git or tarball URLs) and `strictDepBuilds` (install scripts run only for packages in `allowBuilds`: esbuild and workerd).
- **Dependabot** (`.github/dependabot.yml`): weekly update PRs for npm packages and GitHub Actions. Routine updates wait three days after release (`cooldown`); security updates come at once. Cloudflare's tools, Drizzle and React are grouped so they move together, and other non-major updates come as one PR. TypeScript and `@types/node` majors are held, as recorded in Deferred decisions and `.nvmrc`. Actions are pinned to commit SHAs, so Dependabot is how they stay current.
- **Dependabot alerts and security updates** are on for the repository, as are GitHub's secret scanning and push protection.
- **CI audit:** the Audit job runs `pnpm audit --prod --audit-level moderate`, so a known moderate or worse vulnerability in what ships fails the build. Development tools are covered by Dependabot alerts.
- **Overrides** are logged where they're set. Two so far. drizzle-kit still lists the deprecated `@esbuild-kit` loader, which pins esbuild 0.18 (GHSA-67mh-4wv8-2f99, in esbuild's dev server); drizzle-kit never loads it, and the override lifts it to a patched esbuild. Drop it when drizzle-kit removes the dependency. Cloudflare's local tools (miniflare and the Vite plugin) pin `ws` 8.23.1, which has four denial-of-service advisories (GHSA-25qv-j4h4-x525 and others); the override lifts it to 8.23.4, and can go when they pin that or later (added 2027-01-01).
- **Exact pins** for tools that run with our credentials or decide the runtime: `cf`, the Cloudflare Vite and Vitest plugins, and drizzle-kit; and for Better Auth and `@noble/hashes`, which handle passwords and sessions, so each upgrade is a reviewed PR whose auth tests must pass.

## Account settings

One settings page, where users manage their own account. v1 has this page with two parts, change password and delete account; both are ported, and the rest is new. Better Auth's user endpoints cover most of it.

- **Profile:** display name, username and avatar.
- **Username:** can be changed at any time, with no limit. It stays unique regardless of case, and the old name is free for anyone to take at once. Nothing breaks, because friendships, shares and invites refer to the user id, not the username.
- **Avatar** (built 2026-12-23): shown in a circle everywhere a user appears: the app's header, where it opens the account menu, and later friend lists, friend requests, shared places, activity and notifications.
  - *Without a photo:* their initials on one of six brand colors, picked from the user id so friends look different at a glance. It's drawn in the browser, so nothing is stored, and it also stands in when a photo can't load.
  - *With one:* the browser crops the middle square and shrinks it to 256 px, and it's saved as soon as it's chosen. Positioning it by hand was left out: avatars are small, and a cropper that works by touch, mouse and keyboard is a sizable piece of work. It could be added later without changing what's stored.
  - *Routes:* `PUT` and `DELETE /api/users/me/avatar`, and `GET /api/users/:id/avatar`, through the same checks, WebP conversion, upload limit and caching as place photos. The file is one object in the photos bucket, `photos/<owner>/avatar-<id>`, and its key is `users.avatar_key`, which no request can set. Replacing or removing the photo deletes the old object.
  - *Who sees it:* only its owner until friends exist (build step 6); then anyone who can see the user, including someone they send a friend request to.
- **Sign-in:** change the email (the new address must be verified first), change the password (only on accounts that have one, and only with the current password, as in v1), and link or unlink Google. The last way to sign in can't be unlinked.
- **Delete account:** immediate, with no grace period. The user signs in again first (password, or a fresh Google sign-in) and types a confirmation. Their places, notes, favorites, categories, friendships, shares in both directions, activity, notifications, invites and sessions are deleted, along with their photos and avatar in R2. Friends' saved copies of their places stay, since each copy belongs to the friend and has its own photo. Admins can still delete any user from the admin panel.

**How it's built** (the API, 2026-12-21; `apps/api/src/auth/account.ts` and the Better Auth config). The page calls Better Auth's own endpoints, which act only on the signed-in user, whatever the body names:

- **Profile:** `update-user` with `name` or `username`. A name changed there must pass `displayNameSchema` (400 `INVALID_DISPLAY_NAME`); a new account's name is trimmed and shortened to 50 characters instead, or made from the email when empty, so a long Google name can't fail a Google sign-up. The username plugin checks a new username as at sign-up. `update-user` refuses the email and every app-only field.
- **Changing the email** (decided 2026-12-21): `change-email` emails the *current* address a link to approve the change; approving sends a link to the new address; only opening that link changes the email, which stays verified. So a stolen session alone can't move the account to another address. An address that already has an account gets the same answer and no email. The links are signed tokens that last 24 hours, and stop working once the email changes; the second email's text is chosen by the user being verified already (`sendVerificationEmail` serves both). Both links return to the page's `callbackURL` (same origin only), with `?error=` on failure.
- **Changing the password:** `change-password` with the current password; the page sends `revokeOtherSessions`, and this device gets a new session. An account without a password is refused (`CREDENTIAL_ACCOUNT_NOT_FOUND`).
- **Linking Google:** `link-social`, which goes through Google like a sign-in (PKCE and state) and returns to the page. Only a Google account with the same email can be linked (Better Auth's default); linking a different address is left for later if asked for.
- **Unlinking Google:** `unlink-account` with the link's row id from `list-accounts`. It needs a sign-in in the last 5 minutes (below), and refuses to remove the last way to sign in.
- **Recent sign-in** (decided 2026-12-21): Better Auth's `freshAge` is 5 minutes, down from a day. Deleting the account without the password, and unlinking Google, need a session that began within it: a Google-only user signs in with Google again just before deleting.
- **Deleting the account:** `delete-user`, with the password or within 5 minutes of signing in; the typed confirmation is the page's. It deletes the user's row, and the database's cascades delete everything they own (tested in `schema.test.ts`). A system account (the welcome friend) is refused with 403 `SYSTEM_ACCOUNT`; nobody can remove one through the app. Their photos and avatar are then deleted from R2, after the response (`afterDelete`).
- **The page** (built 2026-12-21, `/settings`; `apps/web/src/pages/Settings.tsx` and `apps/web/src/settings`): one centered column of cards (Profile, Email, Password, Google, Delete account) under a small header, not the auth pages' brand panel. It's a working page inside the app, long enough that half the width would double the scrolling, and it will sit in the app's own navigation once the dashboard exists. Illustrations come to in-app pages at the design step (build step 9) as small spot art for empty states and confirmations, not as a side panel. A signed-out visit goes to `/sign-in?redirect=` and comes back.
  - *Profile* saves only what changed. *Email* refuses the current address before asking the API, and the links return to `/settings?email=link` (with `&error=` on failure), where the notice says which step it was. Both links return to the same address, so the page remembers the new address in `localStorage` when the change starts (`apps/web/src/settings/pending-email.ts`). Not `sessionStorage`: a link clicked in a mail app opens a new tab, which starts with empty session storage. It holds only the person's own new address, nothing that signs in, and lapses after 24 hours with the links. Once the account's email equals it, the confirmation was opened ("Your email is now …", and it's forgotten); before that, the approval ("We've sent a link to …"). A link opened in another browser gets wording that fits either step. Found on the preview, 2026-12-21: the first notice read as if the change were still pending after the final link.
  - *Password:* an account with one changes it (current, new, again); a Google-only account gets **Email me a link** instead, a password reset to its own address, which creates the password (Better Auth's reset adds one when there's none). That proves the person reads the inbox rather than trusting the session alone, and the reset signs out every device.
  - *Google:* **Link Google** goes through Google and returns with `?google=linked` or `?google=failed&error=`. **Unlink** shows only when the account also has a password, and sends the link's row id from `list-accounts`.
  - *Delete account:* opens in place (no modal, so no dialog library yet), asks for the password, and enables the button only once "delete" is typed. A Google-only account first signs in with Google again, returning to `/settings?reauth=delete` with 5 minutes to finish. Afterwards the browser goes home, which says the account was deleted.

## Admin panel

Built 2026-12-27: `/admin` in the app, `/api/admin` in the API (`apps/api/src/routes/admin.ts`). Better Auth's admin plugin wasn't used: it brings roles, bans and signing in as other users, none of which are wanted, and it would add columns beside `is_admin`.

- **What an admin sees:** each account's name, username, email and whether it's confirmed, plan, join date and number of places, searchable by name, username or email. Never what's in an account: no places, notes, photos or friends.
- **What an admin can do:** move an account between the free and paid plans, send it a password reset, and delete it.
- **A password reset** emails the person the same link "Forgot password?" does, counted against the same limit for their account. The admin never sees the link or sets a password, so nobody who gets into an admin's account can use it to get into someone else's.
- **The layout:** rows with the buttons at the end, or cards on a screen too narrow for them (under 64rem). It's one table either way.
- **Who is an admin** (decided 2026-12-27): only a command run from a Cloudflare login changes it, not the panel, so someone who gets into an admin's account can't make more admins. `pnpm --filter @wwt/web admin:staging <username>` (or `admin:local`, `admin:preview`, `admin:production`), with `--remove` to undo it. The account needs a confirmed email.
- **Everyone else** gets a 404 from the API and "Page not found" in the app. The role is read from the database on each request, so removing it takes effect at once.
- **Deleting an account** needs a sign-in in the last 5 minutes, as deleting one's own does, and the page asks for the username to be typed. It deletes what deleting one's own account does, photos included, and signs the person out. They aren't told.
- **Protected accounts:** an admin's account can't be deleted here (403 `user_is_admin`), one's own included; remove the role first. The welcome friend and demo accounts aren't listed, and can't be changed.
- **A record:** each plan change, password reset and deletion is written to Workers Logs as `AdminAction`, with the ids of the admin and the account.

| Route | What it does |
| --- | --- |
| `GET /admin/users` | Accounts, the latest to join first, a page at a time; `?q=` searches |
| `PUT /admin/users/:id/plan` | Set the plan |
| `POST /admin/users/:id/password-reset` | Email them a link to set a new password |
| `DELETE /admin/users/:id` | Delete the account |

## Plans and payments

At launch nobody pays: everyone is on the free plan, and the admin panel can set a user's plan by hand. Charging comes later (build step 12, with Stripe). These rules hold from the start, so turning payments on adds a webhook and a checkout button rather than reworking the limit checks.

**One plan, one check**

- **`users.plan` is the only thing a limit check reads.** It's read from the database at the moment of the check, never from a cached session or from anything the browser sent. Stripe, when it comes, only ever writes this column; nothing asks Stripe whether a user may add a place.
- **One helper enforces the limits:** `requireCanAdd(db, user, resource)` in `apps/api` counts the user's places or custom categories and calls `canAdd` from `packages/shared` (which holds `PLAN_LIMITS`). If the user is at the limit, it answers 403 `plan_limit`. Every route that adds a place or a category uses it: creating a place, saving a copy of a friend's place, offline sync, and creating a category. Each of those routes gets a test in which a free user at the limit is refused.
- **Special accounts need no special cases in the helper.** Demo accounts are created on the paid plan (every feature unlocked), and keeping a demo sets the plan to free. The welcome friend's system account skips the check, as recorded under Friends and sharing.
- **Limits are pricing, not security.** The count and the insert are separate statements, so two adds at the same moment can go one or two past the limit. That's accepted: it costs nothing, and offline sync already makes counts approximate.
- **Lapses** follow the existing rule: nothing is deleted or hidden; only adding past a limit is blocked (`canAdd`).

**Who can change a plan**

- **Only the admin panel now, and the payment webhook later.** No route a user can call takes a plan. `updateProfileSchema` has no plan field, and zod drops keys a schema doesn't list.
- **Better Auth's own endpoints:** its update-user endpoint accepts any extra user field declared without `input: false`. In step 4, `plan`, `is_admin`, `is_demo`, `demo_expires_at` and `is_system` are declared with `input: false`, and a test checks that a user can't set them through Better Auth.

**When charging starts (step 12)**

- **Never trust the browser about payment.** The API creates each Checkout session with a price id from its own config. Returning to the success URL changes nothing; only a verified webhook changes the plan, and the app reads the plan again afterwards. Checkout and the Customer Portal are Stripe-hosted pages reached by navigating to a URL the API returns, so the CSP doesn't change.
- **The webhook** is the one path exempt from the same-origin check (see Request hardening). It verifies Stripe's signature over the raw body before parsing anything, using Stripe's Web Crypto verifier, and refuses events outside Stripe's five-minute tolerance.
- **Webhook handlers set state rather than apply changes.** Each one sets `users.plan` from the subscription's current status in the event, so retries, duplicates and out-of-order delivery leave the same result. Any handler with a side effect that mustn't repeat, such as an email, first records the event id and skips ids it has seen.
- **Secrets:** the Stripe secret key and webhook signing secret are Worker secrets, set per environment, with test-mode keys on staging. They never go in the repository or `cloudflare.config.ts`.
- **Schema:** no Stripe columns until then. Better Auth's Stripe plugin, if used, adds its own (a customer id on users and a `subscription` table) in that step's migration. Whether the plugin writes the subscription and `users.plan` together, or our handler does it in one `batch()`, is checked when the step begins.

## Demo mode

A "Try the demo" button gives each visitor a private, temporary account, pre-filled with sample data and with every feature unlocked. Each click starts a fresh copy, deleted after 24 hours unless the visitor turns it into a real account.

- **One sandbox per visitor, not a shared login.** A shared demo account would show one visitor's edits to the next, invite vandalism, and break when two people use it at once.
- **Seeded content** (chosen 2026-12-27): 15 real places, four in each default category and three in a custom one, Swimming Holes, with made-up dates and notes. They're in `apps/api/src/demo/content.ts`. The sample photos are public domain or CC0, each with its source beside it, and ship with the app under `seed/demo/` (as the welcome friend's do), so each new demo copies rows, not images.
- **Demo friends:** Sam Rivera, Priya Shah and Theo Lindgren are already friends and have shared two places each with the demo user. The welcome friend is added too, as at signup. A pending friend request, from Jordan Blake, and unread notifications show the social features on first load.
- **One set of demo friends serves every demo.** They're system accounts (`users.is_system`) with fixed ids, seeded on deploy with the welcome friend, so nobody can sign in as them, and a real account can't find them. Unlike the welcome friend, they can be shared with, so a visitor can try sharing. Nobody sees another demo through them: a friend's friends are never shown.
- **Starting one** (built 2026-12-27, `POST /api/auth/sign-in/demo`, a small Better Auth plugin in `apps/api/src/auth/demo.ts`): the button is on the signed-out home page, sign-in and sign-up. The account is on the paid plan, with a made-up username and an address that can't get mail (`.invalid`). If filling it fails, it's deleted again and the visitor is told the demo is unavailable.
  - *Its places* count as added on the day of the visit, so the latest trip comes first, and write no activity, which would push the friends' shares down the feed.
  - *Its session* lasts 24 hours and isn't renewed (Better Auth's "don't remember me"), so closing the browser can end the demo sooner. The alternative, a lasting cookie, would be renewed for 30 days, past the demo's end.
- **Walled off from real users:** a demo account can't find, friend or share with real accounts, and real users can't find it. A demo's friend request is answered like any other but reaches nobody, so it can't be used to learn who has an account; invite links can't be made or accepted (403 `demo_account`). Changing email, password or Google linking is refused by the API (`DEMO_ACCOUNT`), and settings leaves those sections out. The admin panel doesn't list demos.
- **Everything else works**, including the paid-tier features, uploads and offline mode.
- **Cleanup** (built 2026-12-27, `apps/api/src/demo/cleanup.ts`): a Cron Trigger deletes expired demo users every hour, with their data cascading, and the R2 photos and avatars they uploaded. Sample photos aren't in R2, so it can't delete them.
  - *Files first, then the account:* if R2 fails, the account is still there for the next run to try again. A demo that fails is logged and doesn't stop the others.
  - *At most 500 a run,* the oldest first; the next run takes the rest. Each run that finds any logs `DemoCleanup` with how many it deleted.
  - *Not on previews:* Cloudflare runs schedules only on the deployed Worker, and refuses a preview whose config has one, so the config leaves it out there. Demos started on a PR's preview stay in the preview database until it's next reset. That's accepted, since it holds only test data.
- **Abuse protection:** demo creation is limited to 5 a minute per IP address and protected by Cloudflare Turnstile, a free CAPTCHA alternative.
  - *Managed mode, shown only if needed* (decided 2026-12-27): most visitors see nothing, and one Turnstile isn't sure about ticks a box. Its Invisible mode never shows a box, but requires naming Cloudflare's privacy addendum in our privacy policy.
  - *Loaded on the click,* so visitors who don't ask for a demo never contact it.
  - *Checked by the API:* the browser's token means nothing until Cloudflare confirms it (`apps/api/src/auth/turnstile.ts`). If Cloudflare can't be reached, or the secret is missing or wrong, there are no demos (503) and the error is logged.
  - *Widgets:* one for staging and its previews, allowing `beta.where-was-that.com` and the account's `workers.dev` subdomain; production gets its own at launch. The site key is public, in `apps/web/src/demo/turnstile.ts`; the secret key is a Worker secret, `TURNSTILE_SECRET_KEY`. Local dev and tests use Cloudflare's test keys, which pass everyone.

**Keeping a demo** (built 2026-12-27, `apps/api/src/auth/keep-demo.ts`). A "Create an account to keep this" link, on the home page's demo banner and in settings, leads to `/keep-demo`, which turns the demo into a real account in place:

1. The visitor adds a name, username, email and password, or continues with Google. **Nothing changes until the email is proved theirs:** by the link sent to it, or by Google.
2. What they added themselves stays: their places, notes, photos and categories.
3. Sample data goes: the seeded places (marked `is_sample`) with anything the visitor changed or added on them, the Swimming Holes category if it's left empty, the demo friends and their shares, and the seeded notifications. The welcome friend and its shares stay, since every real account starts with them; otherwise the new account has no friends, ready for real ones.
4. `is_demo` and `demo_expires_at` are cleared, and the plan becomes free. If they added more than the free limits, the lapse rules apply: nothing is deleted, but they can't add more until they upgrade or go under the limits.

How it works:

- **By email:** the details wait in Better Auth's `verifications`, with the password and the link's token hashed. Only the latest link works, and only once, so a mistyped address can be fixed. It can be opened on any device, and signs in there; the demo's own session ends.
- **It doesn't say who has an account:** the form answers the same for an email that already has one, whose owner gets an email saying so instead of a link.
- **The demo waits for the link:** asking moves the demo's end to 24 hours from then, but never past 48 hours from its start, or asking again and again would keep a paid-plan account for free. A demo that has ended can't be kept, since the cleanup may have deleted some of its files.
- **With Google:** the demo's id travels in the server's part of the OAuth state, taken from the session, so a browser can't name another demo. When Google returns, the demo is given its email just before Better Auth looks for the account (in the provider's `mapProfileToUser`, the only step in between), so the account it links and signs in to is the demo. A Google login that already has an account here is refused (`DEMO_GOOGLE_TAKEN`): the visitor stays in the demo, rather than being switched to the other account and losing it.
- **Merging a demo into an existing account isn't offered.** It would need to move places, photos and categories between accounts, for a case that should be rare. Revisit if people ask.

## Friends and sharing

Friendship is mutual and needs consent: one person asks, the other accepts. Nothing is visible to a friend until the owner shares a specific place with them. A place without a share row stays private, whatever the friendship status.

Friendship lifecycle (4 states):

- **None** → send a request → **Pending**
- **Pending** → accept → **Friends**; cancel, or 30 days → **None**; decline → gone for the recipient, still pending for the sender
- **Friends** → unfriend → **None** (every share between the two is deleted)
- **Friends**, or a request received → block → **Blocked** (friendship and shares deleted; no new requests from the blocked person) → unblock → **None**

Only the Friends state lets places be shared. Leaving it by unfriending or blocking deletes every share between the two people.

**The welcome friend**

Every new account starts with one friend: Michael, the founder, a nod to the friend every MySpace profile started with. The account is a system account, separate from Michael's personal one, and it has shared a handful of his favorite real places, with photos and notes, so "Shared with me", the Friends map layer and the activity feed have something in them on first load.

- **At signup** (built 2026-12-26): one `batch()` writes an accepted friendship (the one exception to consent, since the user can unfriend), a share with notes for each welcome place, and a `place_shared` notification for each. It runs in Better Auth's after-create hook, so a failure is logged rather than failing the sign-up, and does nothing in a database that isn't seeded. The shares carry the time each place was first shared, not the signup's, so they match its one activity event and later shares sort above them. Accounts made before the first seed don't get it. Demo accounts get the same at creation, and will keep them when converted.
- **Nothing can be shared with it:** nobody reads the account, so it isn't in the list of friends to share a place with, and the API refuses it (409 `not_friends`). `GET /friends` marks it `isWelcome`, by its id; the friends page says who it is, and that unfriending or blocking it is for good.
- **Otherwise an ordinary friend:** unfriending or blocking deletes the shares, saved copies count toward the place limit as usual, and deleting an account removes the friendship.
- **No re-adding:** the account can't be found by username or email and has no invite link, so an unfriended welcome friend is gone for good. Logged in Deferred decisions.
- **A system account (`users.is_system`):** "Michael", `@wherewasthat`, with the same id everywhere. It has no Better Auth account row, so nobody can sign in as it, and its email address can't receive mail (`.invalid`), so a password reset can't take it over. Nobody sees its friend list, which is everyone. Plan limits and friend-request rate limits skip it; the admin panel hides it from user lists and can't delete it; its username is taken by its own row.
- **Managing the places:** they're written in the repository, `apps/api/src/welcome/content.ts`, at most 12, and `apps/web/scripts/seed.ts` makes a database match it, along with the demo friends: `pnpm --filter @wwt/web db:seed:staging` (or `:local`, `:preview`, `:production`). CI runs it after each staging and preview deploy; production's follows the first migration, until production deploys from CI. Running it again changes nothing that hasn't changed there. A new place is shared with everyone still friends with the account, with a notification, so visibility stays a plain share lookup; someone who removed a place from their list doesn't get it back. A place taken out is deleted, with its shares.
- **The photos ship with the app,** rather than being in R2 (decided 2026-12-26): `apps/web/public/<imageKey>/{display,thumbnail}.webp`, for keys under `seed/`, which the API reads through the `ASSETS` binding. Nothing has to be uploaded to each environment, so CI's tokens still can't touch R2. They're already public in the repository, so being reachable by address costs nothing. A new photo needs a new key, since browsers keep each for a year. `cwebp` makes the files, and drops the location a phone puts in a photo. The demo's sample photos work the same way. So does the account's avatar, a photo of Michael and his dog at `seed/welcome/michael.webp` (added 2026-12-27); the demo friends keep their initials, since they're made up.

**Finding a friend**

- By exact username or email only, case-insensitive. Usernames are 3 to 30 letters, numbers, underscores and dots, stored lowercase. There is no public directory or search, so nobody can browse users or check whether an email has an account.
- By invite link, for someone with or without an account (built 2026-12-26, decided the same day):
  - **One person per link.** "Make an invite link" on the friends page gives a fresh link to share or copy. It works once, for 14 days, so one that's forwarded or posted lets only one person through. 20 links a day each.
  - **Friends at once.** The page names who it's from, with their photo, and one tap accepts. Both have agreed, one by sending the link and the other by that tap, so there's no request to answer. This replaced sending a request at sign-up.
  - **The token stays out of logs.** The link is `/invite#<token>`: browsers never send what follows the `#`, and the page sends the token in request bodies. The database holds only its SHA-256 hash, so a link is shown only when it's made.
  - **Through sign-up:** the page keeps the token in localStorage, since the confirmation email opens a new tab, and returns to the invite after a sign-in, a Google sign-up or the emailed link. Confirming the email on another device loses it; opening the link again works, since nothing is used up until it's accepted.
  - **Refusals:** used, expired, made-up and deleted links all get the same answer, and so does someone the inviter has blocked. The inviter's own link, and one between people who are already friends, isn't used up.

**Request and friendship rules**

- The recipient can accept or decline. Declining is silent: the sender's request simply never turns into a friendship.
- **Sent requests show only what was typed** (decided 2026-12-26), as pending, whether or not anyone has that username or email, until accepted, cancelled or 30 days old. The hourly cleanup then deletes them, since each holds the username or email typed. Showing the person would let anyone test an email for an account and learn whose it is, and a request that vanished would give a decline away. The cost: a mistyped name looks the same as a slow answer. This is why requests have a table of their own, since a friendships row needs two people.
- **By username, a few answers are specific,** because they're about someone the sender already deals with: already friends, blocked by you, or friends at once when the other had already asked. By email none of these is said, since it would tell whose email it is; such a request to a friend reaches nobody.
- An email matches only once verified, so nobody can sign up with someone else's address and collect their requests. The welcome friend and demo accounts are never matched.
- The sender can cancel a pending request.
- Either friend can unfriend at any time. Unfriending deletes the shares in both directions, in the same `batch()`.
- Blocking removes the friendship and its shares, and stops the blocked person from sending new requests. They aren't told: their own requests, old and new, look pending and reach nobody.
- **Unblocking** (decided 2026-12-26) is in settings, under Blocked people. Only whoever blocked can undo it, and it doesn't restore the friendship or shares. Only a friend or someone who sent you a request can be blocked, since nobody else's id is known.
- Each user can send 20 friend requests in 24 hours, cancelled ones included, counted in the database.
- **Photos:** an avatar is seen by its owner, their friends, and anyone they've sent a request to.
- **The web app** (built 2026-12-26) has it all on `/friends`, linked from home with the number of requests waiting.

**Notifications**

In-app only, built 2026-12-26. A bell in the header counts the unread ones and opens `/notifications`.

- **The bell's dropdown** (built 2026-12-27) shows the latest five when a mouse hovers over it, so checking them doesn't mean leaving the page. Clicking the bell still goes to the page, which is all a touch screen gets, having no hover. The keyboard opens it with a small button that shows beside the bell when it's reached. It's a Radix Popover, not their Hover Card, which keeps the keyboard out of what it shows.
- **What makes one:** being asked to be friends, and someone accepting your request or invite link. Sharing a place adds its own. Declining, cancelling, unfriending and blocking never do.
- **Seen is read.** Opening the page marks what it shows as read, and so does the dropdown once it's been open for a second (so passing over the bell clears nothing), by id, so anything that arrives meanwhile stays unread. Those keep a "New" label until the list next loads.
- **None outlives what it's about.** A request's notification goes when it's answered, cancelled or 30 days old, and sending again replaces it rather than adding another. Everything between two people goes when they unfriend or one blocks the other.
- **New ones appear within a minute** while the app is open and in view, by asking for the count once a minute. Pushing them live (a WebSocket and a Durable Object) isn't worth it at this size.

**Sharing a place**

- From a place's page, Share opens a list of friends to tick. Only accepted friends appear. Each has their own "Include my notes", off to start (decided 2026-12-26), so one friend can see the notes while another sees only the place.
- Saving sends the whole list. If someone on it is no longer a friend, nothing changes and the list reloads.
- The owner sees who a place is shared with, and can remove anyone from it.
- The friend gets an in-app notification (no email), once: changing whether notes are included doesn't send another, and it goes if the sharing stops. An activity event is recorded with the same moment as the shares it's about (`created_at` = `shared_at`), so the feed can show it only to those friends and never hint that someone else was added. Sharing a whole category in one step comes after launch.

**What a friend sees**

| Shared | Not shared |
| --- | --- |
| Title, description, photo, pin, date visited, the owner's category name | The owner's other places, favorites and friend list |
| The owner's notes, if the owner ticks "include notes" when sharing | Anything once the share or the friendship ends |

The address isn't sent either, though the exact pin is. A friend can star a shared place; the star is theirs, and the owner never sees it.

A friend can save a copy of a shared place into one of their own categories. The notes stay behind, even when they were included (decided 2026-12-26). The copy is theirs: its photo is copied to a new R2 object, and it stays when the share or the friendship ends. It takes the title, description, date, pin and photo, not the address, which friends don't see. Saving one leaves the original shared, since it still has the notes and any later changes; a checkbox, off to start, removes it from Shared with me in the same step (decided 2026-12-26). A friend can also remove a shared place without copying it. Either way the owner sees it's no longer shared with them, and can share it again. Copying a photo counts toward the same per-minute allowance as uploading one. A shared place's page shows the copy once there is one, instead of offering another, and the main map shows only the copy where both pins would sit on the same spot (built 2026-12-26). A share always shows the exact pin; there is no approximate-location option.

**Where friends' places appear**

- **Shared with me** (map built 2026-12-26): a map and list of every place shared with you. With more than one friend sharing, each has a switch, and the map and list follow them together. Whoever is switched on is in the address (`?friend=<id>`, once for each).
- **Friend's page:** only the places that friend has shared with you. This is Shared with me filtered by friend (`/shared?friend=<id>`), linked from the friends list.
- **Main map** (built 2026-12-26): shows your places and friends' together to start, with All, Mine and Shared with me to choose between (`?show=mine`, `?show=shared`). It replaces the planned on-off "Friends" toggle, so friends' places can be seen alone too. It combines with Favorites only, which counts your stars on friends' places, and appears once someone has shared a place with you.
- **Friends' pins** are square with a person on them, where yours are teardrops, in a color for each friend, repeating after six. A square of it beside each name on Shared with me is the legend. Avatar colors weren't used, since two friends can have the same one, nor the category's: it belongs to the owner, and could match a different category of yours.
- **Dashboard activity:** for example, "Sam shared Blue Lake campsite with you".
- **Offline:** places shared with you are cached for viewing without signal.

**API endpoints**

| Endpoint | Purpose |
| --- | --- |
| `POST /friends/requests` | Send a request by username or email |
| `GET /friends/requests` | Incoming requests, with who sent them, and outgoing ones, with only what was typed |
| `POST /friends/requests/:userId/accept`, `/decline` | Accept or decline whatever that person sent |
| `DELETE /friends/requests/:id` | Cancel a request, by its own id, since the sender isn't told whose it is |
| `GET /friends`, `DELETE /friends/:userId` | List friends, unfriend |
| `GET /blocks`, `POST /blocks/:userId`, `DELETE /blocks/:userId` | The people you've blocked; block, unblock |
| `GET /places/:id/shares`, `PUT /places/:id/shares` | Who the owner shares a place with; set exactly those friends |
| `GET /shared` | Places shared with me, with their notes where included. The app filters this one list by friend |
| `GET /shared/:placeId/photo/:size` | A shared place's photo, only while it's shared |
| `PUT /shared/:placeId/favorite` | Star or unstar it, for the viewer only |
| `POST /shared/:placeId/copy` | Save a copy of a shared place into one of my categories, and optionally remove the original from what's shared with me |
| `DELETE /shared/:placeId` | Remove a place from what's shared with me |
| `GET /notifications`, `POST /notifications/read` | In-app notifications, a page at a time with the unread count; mark the ids the user has seen as read |
| `GET /activity` | The dashboard activity feed, filtered by All, Mine or Friends, a page at a time |
| `POST /invites` | Make a new invite link; the token is returned only this once |
| `POST /invites/look` | Who a link is from, signed in or not, with the token in the body; 30 a minute per caller |
| `POST /invites/accept` | Use an invite link, with the token in the body |

## Image optimization

Images don't cost anything in the database: D1 stores only each photo's R2 key, a short string. What image optimization saves is R2 storage, upload time on weak signal, and page load time. At 200 users, a well-compressed library should stay inside R2's 10 GB free tier.

**Through the Worker, not presigned URLs** (decided 2026-12-23). The plan had been for browsers to upload straight to R2 and for photos to have public addresses. Compressed photos are small enough to send through the API, which is better here: every view checks who is asking, so a photo stops being visible when its place stops being shared; there are no R2 keys to manage and no cross-origin rules; the CSP stays closed; and the server checks the file itself. The cost is a Worker request for each photo a browser hasn't cached. Revisit for large files, such as video.

**How it works**

- **Compress in the browser at capture.** Make two versions: a 1600 px display image (about 200 to 400 KB) and a 400 px thumbnail (about 20 to 40 KB) for cards, lists and map popups.
- **Format:** stored and served as WebP. Browsers that can make WebP upload it. Safari, and so every iPhone browser, can't (asked for one, it returns a much larger PNG), so it uploads a JPEG, and **the Worker converts that to WebP** and never stores the JPEG (decided 2026-12-23). AVIF is smaller still, but slow to make; leave it for later.
  - *How:* `@jsquash/jpeg` and `@jsquash/webp`, Squoosh's codecs in WebAssembly, pinned exactly. A conversion took about 0.2 seconds of CPU for both sizes on a laptop.
  - *Safety:* a JPEG's dimensions are read from its header and refused over 1600 or 400 px before it's decoded, so a small file can't claim a size that exhausts the Worker's memory. If a conversion fails, the error is logged and the JPEG is stored, so nobody loses a photo over its format.
  - *Not chosen:* encoding WebP on the iPhone would shorten the upload too, but adds a download and needs a looser CSP; Cloudflare's image service is metered.
- **Strip metadata.** Redrawing through a canvas drops EXIF, including the camera's embedded GPS and device details. The place's own pin is stored separately, and only the owner decides who sees it.
- **Fix orientation.** The photo is decoded by an `<img>`, which applies the camera's rotation before it's redrawn. (`createImageBitmap` was the first plan, but it holds the whole decoded photo in memory, which is a risk with 48-megapixel photos on iPhones.)
- **Keep the whole photo.** v1 cropped everything to 16:9; here only list thumbnails are cropped, by CSS.
- **Routes:** `PUT /api/places/:id/photo` takes a form with a `display` and a `thumbnail` file, `DELETE` removes the photo, and `GET /api/places/:id/photo/:size` serves one size, to the owner only until sharing exists (build step 6). Uploads are limited to 20 a minute per user.
- **Storage:** one private bucket per environment (`where-was-that-photos`, `-staging`, `-preview`, and a local one in dev). A place's `image_key` is `photos/<owner>/<id>`, with an object for each size under it. A new photo gets a new key.
- **Caching:** `private`, for a year, in the viewer's own browser only. The web app adds the image key to the address (`?v=`), so a replaced photo has a new address. A friend who has already seen a photo may keep that cached copy, as they could a screenshot.
- **Load efficiently:** `loading="lazy"` on images below the fold, thumbnails in every list, and the full image only on the place page.
- **Clean up:** replacing or removing a photo, or deleting its place or account, deletes its files after the response. A failure is logged and leaves only an unused file. Only keys under the owner's own `photos/<owner>/` are ever deleted, so shared sample photos are safe.

**Rough storage estimate** (assumes 200 users with 100 photos each)

| Item | Size |
| --- | --- |
| One display image plus thumbnail | About 330 KB |
| 20,000 photos | About 6.6 GB, inside the 10 GB free tier |
| Beyond the free tier | About $0.015 per GB a month, no egress fees |

The alternative to making sizes in the browser is Cloudflare's image transformations, which resize on request. That would mean storing only one original, but it is metered past a monthly free allowance. Making the two sizes at capture costs nothing and also works offline. Prices and allowances are approximate; check them before deciding.

## Brand kit

Decided 2026-12-27 from mockups of three dashboard directions (map first, photo album, park sign): **map first**, clean white and pine around a map, with the sunset orange kept for what matters. It replaces the first draft (cream pages, Fraunces headings, Inter text), which looked like many other sites and was harder to read in bright sun.

**Palette** (`apps/web/src/styles/tokens.css`)

| Token | Hex | Use |
| --- | --- | --- |
| `--pine` | #16323E | Text, links, primary buttons and the header in light mode; the logo's mountains |
| `--night` | #10252F | Page background in dark mode; text on orange |
| `--river`, `--river-light` | #2F7F8C, #8CC3CB | Focus rings, light and dark |
| `--mist` | #E4EFF0 | Behind groups of cards, info messages |
| `--sunset`, `--sunset-light` | #EB8942, #F39A55 | Favorites, highlights, the notification count; primary buttons and links in dark mode. Too light for text on white |
| `--white` | #FFFFFF | Page background in light mode |
| `--red`, `--red-light` | #A3322A, #FF9D8F | Errors and deleting |

`tokens.test.ts` checks every text and background pair for WCAG AA contrast (4.5:1 for text, 3:1 for borders and focus rings) in both modes; a new pair is added there. The 16 category colors are set apart from the palette (see Custom categories).

**Light and dark mode.** Colors work in two layers. Palette tokens (`--pine`, `--sunset`) are used only to define semantic tokens (`--color-bg`, `--color-text`, `--color-accent`), and components use only the semantic ones. Dark mode is then a second mapping of the same semantic tokens, chosen by the device setting. Both modes ship at launch: a dim screen matters at a campsite at night.

**Font: Atkinson Hyperlegible Next**, for everything. The Braille Institute designed it so similar letters and digits are easy to tell apart, which helps on a phone in bright sun and with coordinates. Headings and the "Where Was That" wordmark use its heaviest weight (800), set slightly tight. It's free (OFL) and self-hosted from the `@fontsource-variable` package: one 33 KB file holds every weight, and rarer letters are in two more that load only when a page needs them. The system font shows until it arrives. No italics are loaded. Maps keep the device's own fonts (see Maps).

**Buttons and fields** (2026-12-28, from the mockups; `apps/web/src/components`): slightly rounded corners, like cards. The main button on a page is solid; the rest are a soft tint, white where they already sit on that tint; what's seldom done, such as deleting, is an underlined link. Only the category toggles are pills. An outline means a switch that's off, and a tick and a fill one that's on. "Continue with Google" is outlined too, close to Google's own button. A favorite's star is drawn, not a character, so it looks the same on every device; it fills with the accent color and keeps its outline, since that color is faint on light tints.

**Pages** (mockups approved 2026-12-27; each ships as its own PR)

- **Header** (built 2026-12-27, `apps/web/src/header`): a slim pine bar on every signed-in page, with the logo (which leads home), the bell, and an account menu holding Friends, Shared with me, Settings, Admin for admins, and Sign out. It's the same on a phone.
  - *It stays at the top as the page scrolls*, rather than hiding and coming back on scrolling up: most pages are short and people come to do something, while a bar that pops in covers what they're reading and needs JavaScript. It scrolls away on very short screens, such as a phone on its side. What the keyboard reaches scrolls clear of it.
  - *Each new page opens at its top*, since the header's links can now be followed from halfway down another.
  - *Over the map it floats* (decided 2026-12-28): at the top of the dashboard there's no bar, only the logo and a box with the bell and the account menu, as in the mockup. Once the page scrolls, the bar takes over and stays until it's back at the top. On a computer only the panel scrolls, so the bar appears at the panel's top with the logo, and the bell and account menu keep floating over the map; on a phone it goes across the screen. It's one element throughout, so an open menu survives the change. Plain pages, such as settings and friends, keep the bar all the time.
  - *Over a place's photo it floats too* (built 2026-12-28), with "All places" under the logo, or beside it once it's the bar. On a phone "All places" takes the logo's place, since there's no room for both and both lead home.
  - *The landing page's header* scrolls away, so its photo has the whole screen.
- **Dashboard** (built 2026-12-28): the map fills the screen, with places, friends and activity as tabs in a panel on the left, or in a sheet over the map on a phone (see Dashboard).
- **Place page** (built 2026-12-28): the same shape, with the photo where the map was. A small map in its corner swaps with the photo, and tapping the photo shows it uncropped. A place without a photo shows its own map there, with "Add a photo" as the main button. Then the title, category and date, description, favorite and edit, notes, sharing, location, and delete last.
- **Landing page** (built 2026-12-28, `apps/web/src/landing`), for signed-out visitors: it opens with the question the app is named after ("Where was that campsite with the palm trees?") beside a real photo, answered by a pin on a small map. Four photos change the question. "Try the demo" is the main button, with "Create a free account" beside it. Then the map, notes, and sharing. Working offline gets a section once it's built. Its places are some of the demo's, so trying it finds them again. Its maps are pictures, so a first visit doesn't wait for the map's code: `pnpm --filter @wwt/web landing-maps` makes them from the app's own basemap, and needs running again when the map's colors change. The photos not on show load only when someone reaches for them. While it isn't known whether a visitor is signed in, the home page shows only the logo, so the landing page never flashes past someone who is.
- **Down By The River Development:** the app is also meant to bring Michael clients. The landing page ends with "Where was that web designer?", answered by a pin on Port Angeles, with links to book a consultation and see more work. Other public pages carry one line in the footer, and the demo's banner a small link (built 2026-12-28), since a business owner trying the demo may never scroll that far. Real accounts never see any of it.
- **Privacy and accessibility** (built 2026-12-28, `apps/web/src/policy`): one policy, written from what the code does, on a page of its own (`/privacy`: Google's consent screen needs an address) and in a pop-up from the footer, so reading it doesn't lose a half-filled form. It must change with the app: a new service, cookie or kind of data goes in the same PR, with the policy's date. Accounts are for people 18 or older, which sign-up, sign-in (a first Google sign-in makes an account) and keeping a demo say.
  - *What it relies on outside the code:* Workers Logs keep requests for 7 days, IP address and browser included, and D1 can be restored to any moment of the last 30 days. Bot Fight Mode can set Cloudflare's `__cf_bm` cookie, which lasts 30 minutes, so the policy lists it. Nothing sent to `contact@where-was-that.com` may bounce, since it's the only way to ask for a copy of one's data.
  - *The pop-up is the browser's own `<dialog>`,* not Radix's, whose scroll lock adds a `<style>` element that the CSP blocks.
- **Footer** (`apps/web/src/footer`): on the landing page, the policy and the signed-out pages, with the policy, a contact address and credits. Settings links to the policy for people signed in.
- **No analytics or cookie banner at launch** (decided 2026-12-27): every cookie is one signing in needs, so there's nothing to ask consent for. Google Analytics would put a banner in front of every visitor, count only those who accept, and loosen the CSP.

**Logo set** (decided 2026-12-27)

| Logo | Form | Used in |
| --- | --- | --- |
| Primary | The sunset pin (a map pin holding pine mountains against an orange sky) beside the "Where Was That" wordmark | Site header, landing page, social cards |
| Badge | A round ringed scene with the same peaks, a sun and a river | Larger spots: splash screen, about page, emails |
| Icon | The sunset pin alone | Favicon, home-screen icon (192 and 512 px, with a maskable version), notifications |

The files and a one-page usage guide are in `docs/brand`. Every version comes from one set of shapes, `apps/web/src/brand/shapes.ts`: the app's `Logo` component draws them, and `pnpm --filter @wwt/web brand` makes the SVGs and icons, so they can't drift apart. The line between the peaks and the sky is clear, not white, so the logo sits on any background. The favicon has fewer, larger peaks, to read at 16 px, and a white edge for dark browser tabs. The web app manifest that uses the home-screen icons comes with the PWA (build step 10).

## Styling: CSS Modules

Chosen: CSS Modules. They fit this redesign well. The brand kit already lives in CSS custom properties, and modern CSS now covers most of what Tailwind used to add. The cost is more files and naming, and nothing stops one-off values unless tokens are used consistently.

|  | CSS Modules | Tailwind |
| --- | --- | --- |
| How it works | One `.module.css` file per component; class names are scoped automatically | Utility classes in the JSX |
| Design tokens | CSS custom properties in one `tokens.css` | The Tailwind theme config, also exported as custom properties |
| Markup | Clean JSX, styling in its own file | Long class lists in the JSX |
| Consistency | Depends on always using tokens; add a lint rule (Stylelint) to enforce it | Built in: you pick from a fixed scale |
| Modern CSS | Native nesting, container queries, `:has()`, cascade layers | Supported, through utilities and variants |
| Unused CSS | Harder to spot when components change | Removed automatically at build |
| TypeScript | A plugin adds typed class names and catches typos | Not needed |
| Speed of building UI | Slower to start, easier to read later | Fast once fluent |

How the frontend is set up:

- **Build with Vite, not Create React App.** CRA is deprecated, and Vite supports CSS Modules out of the box. This applies whichever styling approach is chosen.
- **Use unstyled accessible components** for dialogs, menus, popovers and tabs (for example Radix Primitives), styled with CSS Modules. That gives keyboard and screen-reader support without fighting a theme.
- **Global layers:** `tokens.css` (brand colors, type scale, spacing), `base.css` (reset and typography), then one module per component.
- **Set up 2026-12-20** with the auth pages: `apps/web/src/styles/tokens.css` (the palette, semantic tokens for light and dark mode by `prefers-color-scheme`, spacing and radii; contrast checked) and `base.css`. The brand colors and font replaced the draft ones 2026-12-27 (Brand kit). Routing is React Router (library mode, `createBrowserRouter`, routes in `apps/web/src/routes.tsx`). Radix joins with the first dialog or menu; forms use native elements.
- **zod in the browser runs `jitless`** (`apps/web/src/zod-config.ts`, imported first): zod probes `new Function` once to compile faster validators, and although it catches the CSP's refusal, the browser reports a violation on every page load, which the e2e CSP checks caught.

## Frontend state

Decided 2026-12-21: **no Redux.** v1 used Redux Toolkit; v2 gives each kind of state its own home, and doesn't need a global store.

| State | Where it lives | v1 |
| --- | --- | --- |
| Data from the API: places, notes, categories, friends, activity, counts | **TanStack Query**'s cache: fetched once, shared by every component that shows it, refreshed after each change | The `places` slice: thunks with hand-made loading and error flags |
| Who is signed in | `SessionProvider` (`apps/web/src/auth`), read from `get-session`; the session itself is an httpOnly cookie. A check that fails or takes over 10 seconds is `unavailable`, not signed out: pages say so and offer a retry (`SessionCheck`) rather than redirecting to sign-in | The `user` slice, with the token in localStorage, which v2 forbids (see Authentication) |
| Filters, sort, search text | URL search params (`?favorites=1&category=…`): kept on reload, linkable, and the back button works | `filterFavoritesOnly`, `filterPlaceType` in the store |
| The open place, and the one picked on the dashboard | The route (`/places/:id`), and `?place=<id>` | `selectedPlace` in the store |
| Form fields, open menus, "Saving…" | Component state | Component state |
| App-wide UI bits: toasts, theme | A small React context each | — |
| Places and notes waiting to sync | Dexie (IndexedDB), from build step 10, shown through its live queries (see Offline capture and sync) | — |

**Why not Redux Toolkit:** most of v1's store was a hand-built cache of API answers, and a query library does that job with less code: caching, loading and error states, refetching after a change, retries, and pausing changes while offline. With the session in its context and filters in the URL, a Redux store would have almost nothing left to hold. RTK Query was the alternative (the same cache inside Redux), but it adds a store, a provider and middleware to host it, and Redux would keep a third copy of offline data beside Dexie and the query cache from step 10. Redux becomes worth it if the app grows a lot of state that lives only in the browser, is changed from many places, and is read across distant parts of the screen. Adding it then is straightforward.

**When to revisit:** any of these would make Redux Toolkit worth adding.

- **An editor with undo and redo,** such as a trip planner where places are dragged into a day-by-day route on the map and reordered in a sidebar before saving: every change a named action, and undo mostly a list of past states.
- **Many sources changing the same state in order:** a WebSocket, a sync engine, a worker and the user, where one reducer is the single place every change happens.
- **Debugging that needs a timeline** of every change, as Redux DevTools gives.
- **A larger team,** where Redux's conventions keep many contributors consistent.
- **Lots of derived data** computed from shared client state, where memoized selectors pay off.

Not reasons on their own: highlighting a map pin from its list row (a small context), live friend activity (written into the query cache as it arrives), and sync status (Dexie's live queries). If some client-only state outgrows a context without needing Redux's structure, **Zustand** (a small store with no provider) is the step between.

**How changes feel instant:** small changes are optimistic updates. Starring a favorite updates the cached place at once in `onMutate`, puts the old value back in `onError` if the request fails, and refetches in `onSettled`, so every list and page showing that place changes together. TanStack Query's devtools show every cached query, in place of Redux DevTools.

**In place** since custom categories (build step 5):

- **One module per feature** holds its query keys, fetches and error messages (`apps/web/src/categories/queries.ts`), built on `apps/web/src/api/request.ts`, which parses every answer with its shared zod schema before a component sees it.
- **A new cache for each signed-in user** (`QueryProvider`), so nothing one person loaded can be shown to the next on the same device.
- **A 401 from any request** checks the session again, and a page that needs a user then sends them to sign in and back (`SignInGate`).
- **Retries:** once for a network fault or a 5xx answer, never for a refusal. Requests time out after 10 seconds.
- **Changes** update the cached list from the API's answer rather than loading it again (`useUpdateCached`). A change made before the list has loaded starts that load again instead.

## Environments

Each environment is a mode of `apps/web/cloudflare.config.ts`, which gives it its own Worker and its own D1 database. The config is one function of the mode; an unknown mode stops the build, so a typo can't deploy against the wrong database.

| Mode | Used by | Worker | D1 database |
| --- | --- | --- | --- |
| `development` | `pnpm dev` | local only | local state, placeholder id |
| `test` | Vitest (API tests) | local only | a fresh local D1 per run |
| `staging` | `vite build --mode staging` | `where-was-that-staging` | `where-was-that-staging` |
| `staging`, as a preview | `build:preview` (`isPreview`) | `where-was-that-staging`, as a Worker Preview | `where-was-that-preview` |
| `production` | `vite build` (Vite's default for builds) | `where-was-that` | `where-was-that-production` |

- **A deploy uses the mode its build recorded:** `cf deploy --prebuilt` reads it from `.cloudflare/output`, so what was built for staging can only go to staging.
- **Databases:** created on 2026-12-20 in western North America (`WNAM`, D1's default: nearest to whoever creates it), without read replicas (the preview database too). Their ids are in the config and the `db:migrate:*` scripts; an id gives no access without the account's credentials.
- **Migrations** are applied to a database before code that needs them is deployed: `pnpm --filter @wwt/web db:migrate:staging`, then `db:migrate:production`. `cf deploy` doesn't apply them. CI applies staging's in the deploy job, just before the deploy; production's are run by Michael (after `cf auth login`) until production deploys from CI at launch. So the running code works both before and after a migration, a change that removes or renames a column ships in two steps: first stop using it, then drop it.
- **CI deploys** (decided 2026-12-20): the `Deploy staging` job in `.github/workflows/ci.yml` runs on a push to `main`, after all four checks pass. It builds once (`build:staging`), migrates the staging database, then deploys that build with `cf deploy --prebuilt`, the version tagged with the commit. Runs on `main` are never cancelled, and deploys run one at a time, so a deploy is never stopped halfway.
  - *Credentials:* `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` are secrets of the GitHub environment `staging`, which only `main` may use, so PR runs never see them. The token is limited to this account and the `where-was-that.com` zone, with only Workers Scripts (edit), D1 (edit) and Workers Routes (edit, for the custom domain). Workers Scripts can't be narrowed to one Worker, so the token could also change v1's `api-proxy` Worker; it is kept only in GitHub.
  - *Domains:* the config's `domains` attaches `beta.where-was-that.com` to the staging Worker on deploy, DNS record and certificate included. With a custom domain set, the Worker's `workers.dev` URL is off; its preview URLs stay on, for previews.
- **The local runtime isn't the platform:** workerd on a laptop can allow what Cloudflare refuses (PBKDF2 above 100k iterations was the first case). Anything that leans on platform limits (crypto, CPU, sizes) is checked on the PR's preview before merging.
- **Previews** (decided 2026-12-19): every PR from a branch of this repo gets a Worker Preview of staging, named after the branch, at a `workers.dev` preview URL; each push updates it, and the `Preview cleanup` workflow deletes it when the PR is merged or closed. The `Deploy preview` job builds staging with `isPreview` set (`build:preview`), migrates the preview database, then runs `cf previews deploy --prebuilt`; the URL shows on the PR as a deployment of the `preview` environment.
  - *Their own database:* previews bind `where-was-that-preview`, never staging's, so a PR's migrations can't change staging before it merges. The config refuses a preview of any mode without a preview database. All previews share it, and its data is disposable: if two PRs' migrations leave it in a state the next one can't migrate, delete and recreate it (same name, a new id in the config and the `db:migrate:preview` and `db:reset-preview-on-drift` scripts).
  - *Data lasts between PRs, unless the schema drifted* (decided 2026-12-21): the `Preview cleanup` workflow deletes a closed PR's preview, not the database, so a preview account and its data carry over to the next PR, with no sign-up for each check. The hazard is a migration from a PR closed without merging, which would stay in the database and leave the next preview on a schema `main` doesn't have. So the cleanup also runs `db:reset-preview-on-drift` (`apps/web/scripts/reset-preview-db-on-drift.sh`), with `main` checked out: when the database records a migration that isn't in `main`'s `apps/api/migrations`, it drops every table (views and FTS5 tables first, the rest in one batch with foreign keys deferred) and applies `main`'s migrations, leaving the tables empty. Otherwise it changes nothing. The check goes by migration name, so a migration must not be edited once a preview has applied it: change the schema with a new one. Two PRs open at once share the database, so closing one resets the other's unmerged migration too; its next push applies it again. `cf d1 query` has no local mode, so the script was tested on a throwaway D1 database (2026-12-21): no migrations, no drift, and drift with an FTS5 table and a view.
  - *Credentials:* the GitHub environment `preview` holds its own token (Workers Scripts and D1, edit; no zone access, as previews attach no domains). It allows any branch, since previews run for PR branches; only Michael can push branches here. PRs from forks and from Dependabot get no secrets, so the job skips them.
  - *Not a required check:* the preview can fail (for example while Cloudflare is down) without blocking a merge.
- **Branches and domains** (decided 2026-12-20):
  - *Until launch:* `main` deploys to **staging**, served at `beta.where-was-that.com`, the only live v2 site. The production Worker and database stay unused, so production starts empty at launch (v2 starts fresh; anyone trying beta signs up again on the real site).
  - *At launch:* a `dev` branch joins `main`. Feature PRs target `dev`, and a merge to `dev` deploys staging to `beta.where-was-that.com`. A release PR from `dev` to `main` deploys production to `where-was-that.com`. Both branches get the same ruleset (a PR, passing checks, no bypass), and Dependabot targets `dev`. Each migration therefore runs on staging before production. Fixes go to `dev` first, so the branches don't drift.
  - *Once production is live,* `beta.where-was-that.com` sits behind Cloudflare Access, so only Michael can open it and search engines don't index a second copy of the app. The staging Worker's preview URLs go behind Access at the same time, or they'd be a way around it.
- **Secrets** (`BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `GEOAPIFY_API_KEY`, `TURNSTILE_SECRET_KEY`, `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, later Stripe's) are set per environment with test credentials on staging, and never committed. Each is declared in the config with `bindings.secret()`, and its value is set outside the repository:
  - *Staging and production:* on each Worker, with `pnpm exec cf workers secrets update <NAME> --worker <worker> --type secret_text` from `apps/web` (or the dashboard); it adds a new version of the running Worker with the secret. Production's are set at launch.
  - *Previews:* they don't inherit the staging Worker's secrets. The `preview` GitHub environment holds them (`BETTER_AUTH_SECRET`, `RESEND_API_KEY`, `GEOAPIFY_API_KEY`, `TURNSTILE_SECRET_KEY`), and the `Deploy preview` job uploads them with each deploy (`cf previews deploy --secrets-file`), from a JSON file written outside the repository. All previews share one value, separate from staging's (except Turnstile's: one widget serves both).
  - *Local:* `apps/web/.dev.vars` (git-ignored; copy `.dev.vars.example`) for `pnpm dev` and `vite preview`. The API tests set a fixed test value in `apps/api/vitest.config.ts`, and CI's e2e job writes a random one for each run.

## Monitoring

Cloudflare's own tools, with no third party (decided 2026-12-20; Sentry can be added later, see Deferred decisions).

- **Workers Logs** keeps each deployed Worker's request logs and `console` output, searchable in the dashboard. Query strings are redacted (`redactQueryString`), since they can hold search text and places.
- **Workers Issues** groups failures into issues with no SDK: uncaught exceptions, 5xx responses, and anything passed to `console.error`. The API's error handler logs every unexpected error before answering 500.
- **Readable stacks for the API:** the build makes source maps for the Worker only (Vite environment `worker`), for `cf deploy` to upload. The browser bundle gets none, so the app's source isn't published. The first staging deploy (2026-12-19) confirmed it: the version holds `index.js.map` beside `index.js`. `cf deploy --dry-run` doesn't show maps; `cf workers versions get <id> --include modules,sourcemaps` does.
- **Browser errors** reach the same dashboard through the API. The app listens for uncaught exceptions and unhandled promise rejections and posts each to `POST /api/client-errors` (as well as failures a page handles but should be known about, marked `handled`, such as Turnstile's check failing, with its error code): the message, the stack, and the page's path, never its query string. The API checks the report against the shared `clientErrorReportSchema` and logs it with `console.error` as a `BrowserError`. Browser stacks stay minified, the cost of not publishing source maps.
- **Abuse:** only our own pages can post reports (the same-origin check), each page load sends at most 10, and the same error once. The endpoint joins the rate limits added with sign-in (step 4).
- These settings apply to staging and production; local dev and tests print errors to the terminal.
- **Cloudflare Web Analytics** is not used by v2. The zone's automatic setup injected its beacon into every page, which the CSP blocks. Excluding one hostname needs the Pro plan, so the `where-was-that.com` site was switched to "Enable with JS Snippet installation" (2026-12-19): nothing is injected anywhere, v1 included, and the site and its history are kept. Using it later means adding the snippet and allowing its script and beacon endpoint in the CSP, one directive at a time, with the reason here.

## Hosting and cost at about 200 users

Option 3 should cost about $5 a month at 200 users, almost all of it the Workers paid plan. Nothing in the stack suspends when idle, so there are no cold starts to pay to remove.

| Layer | Service | Approx. monthly cost at 200 users | Notes |
| --- | --- | --- | --- |
| API | Cloudflare Workers, paid plan | $5 | Likely needed once login ships, because password hashing exceeds the free plan's 10 ms CPU limit per request. Includes about 10 million requests a month |
| Database | D1 | $0, included in the Workers plan | About 5 GB storage included |
| Images | R2 | $0 (10 GB free, no egress fees) | Photos and thumbnails, compressed in the browser |
| Map | R2 | About $0.50 | One 36 GB file, which uses up the free 10 GB; photos then cost about 1.5 cents per GB |
| Frontend | Workers static assets | $0 | Served by the API's Worker as static assets (not Cloudflare Pages), on the same origin; also serves the installable offline app |
| Email | Resend | $0 on the free tier | Transactional email, already in use |

Prices are approximate, from memory; check current free-tier limits before choosing. The first costs past these come with growth: D1 storage beyond the included amount, and R2 past 10 GB of photos.

## Architecture options

Chosen: option 3 (TypeScript on Cloudflare Workers with D1), as the best product: no cold starts, about $0 to $5 a month, one vendor, and shared types from database to UI. Option 1 (Python on Cloud Run with Neon) stays the fallback if geo search becomes central. Choosing D1 means choosing Workers, because D1 is only practical to reach from Workers.

|  | 1: Python, Cloud Run, Neon | 2: TypeScript, Workers, Neon via Hyperdrive | 3: TypeScript, Workers, D1 | 3-Py: FastAPI on Python Workers, D1 |
| --- | --- | --- | --- | --- |
| Languages | Python API, TS frontend | TS everywhere | TS everywhere, shared types | Python API, TS frontend |
| Database | Postgres with PostGIS | Postgres with PostGIS | SQLite (D1), no PostGIS; nearby search by lat/lng box | SQLite (D1), no PostGIS |
| Data tooling | SQLAlchemy, Alembic | Drizzle | Drizzle, D1 migrations | Hand-written SQL, wrangler migrations; no SQLAlchemy |
| Cold starts at $0 | API and database | Database only | None | Small |
| Image compression | Server side (pyvips or Pillow) | In the browser, then straight to R2 | In the browser, then straight to R2 | In the browser, then straight to R2 |
| Monthly cost at 200 users | About $0 | About $0 to $5 | About $0 to $5 | About $0 to $5 |
| Vendors | Google Cloud, Neon, Cloudflare | Cloudflare, Neon | Cloudflare only | Cloudflare only |
| Maturity | High | High | High | GA since Sep 2026; package support still early |
| Portfolio story | Python and Postgres backends | Edge TypeScript with real Postgres | Fast, edge-native, full-stack TypeScript | Python at the edge |

D1 has no open-ended transactions, but its atomic `batch()` covers "unfriend and revoke shares". Login on Workers needs the $5 paid plan, because password hashing exceeds the free plan's CPU limit per request. Python Workers sources: [GA announcement](https://blog.cloudflare.com/python-workers-ga/), [InfoQ](https://infoq.com/news/2026/09/cloudflare-python-workers-ga), [packages docs](https://developers.cloudflare.com/workers/languages/python/packages/index.md). Other limits are approximate, from memory.

## Python on Cloudflare Workers: feasibility

A FastAPI backend on Workers is feasible. The runtime is generally available, FastAPI is officially supported, and cold starts are about 1 second. The weak spot is the data layer. D1 is reached through raw SQL or a community SQLAlchemy dialect, and migrations run through Cloudflare's `wrangler` tool rather than Alembic.

| Area | Status for this app | Source |
| --- | --- | --- |
| Language support | Generally available since 21 Sep 2026. FastAPI, Django and Flask supported | [GA post](https://blog.cloudflare.com/python-workers-ga/) |
| Running FastAPI | Built-in ASGI adapter (`asgi.entrypoint(app)`), no uvicorn | [GA post](https://blog.cloudflare.com/python-workers-ga/), [FastAPI docs](https://developers.cloudflare.com/workers/languages/python/packages/fastapi/index.md) |
| Cold start | About 1.0 s importing fastapi, httpx and pydantic, using memory snapshots. Cloudflare's benchmark puts Cloud Run at about 3.1 s | [Python Workers redux](https://blog.cloudflare.com/python-workers-advancements) |
| Packages | Pure Python and Pyodide or PyEmscripten builds only. Ordinary compiled wheels don't work. Cloudflare calls package support "early stages" | [packages docs](https://developers.cloudflare.com/workers/languages/python/packages/index.md) |
| Pydantic, httpx | Work | [Python Workers redux](https://blog.cloudflare.com/python-workers-advancements) |
| Pillow | Available; which features work isn't stated | [Python Workers redux](https://blog.cloudflare.com/python-workers-advancements) |
| D1 queries | Through the binding: `env.DB.prepare(sql).bind(...).all()` | [Query D1 from Python Workers](https://developers.cloudflare.com/d1/examples/query-d1-from-python-workers/) |
| ORM | Community `sqlalchemy-cloudflare-d1` dialect, sync engine only (the async engine needs greenlet, which can't run there) | [PyPI](https://pypi.org/project/sqlalchemy-cloudflare-d1/) |
| Migrations | `wrangler d1 migrations` with plain SQL files. Alembic with the community dialect is unverified | Not documented |
| Postgres instead of D1 | Hyperdrive is supported from Python. Only a MySQL example is published; asyncpg should work through the socket bridge | [GA post](https://blog.cloudflare.com/python-workers-ga/) |
| Password hashing | Not documented. The free plan's 10 ms CPU limit rules out bcrypt and argon2. Calling the platform's PBKDF2 through the JavaScript bridge is the likely path, on the $5 paid plan (same as TypeScript) | Inference |
| Testing | No documented pytest approach. `pywrangler dev` runs the app locally | Not documented |

Compared with option 3 in TypeScript, the infrastructure and cost are identical. The difference is tooling. Drizzle supports D1 directly and shares types with the React frontend. The Python version relies on a community dialect and has little published guidance. If TypeScript throughout is the lean, option 3 is the safer path. Python on Workers works for a demo, as an early adopter.

Leaving Google Cloud doesn't require Workers. A FastAPI container on Fly.io, Railway or Render with Neon keeps option 1's tooling (SQLAlchemy, Alembic, PostGIS) without Google Cloud. Cloudflare Containers is another candidate, but its current status is unverified here.

## Recommendation and next steps

Chosen stack (option 3): TypeScript throughout. A Hono API on Cloudflare Workers, D1 through Drizzle, a React and TypeScript frontend built with Vite and styled with CSS Modules, served by the same Worker as the API on one origin, and images compressed in the browser, then stored on R2. It runs entirely on Cloudflare, has no cold starts, costs about $0 to $5 a month, and shares types from database to UI. The fallback is option 1 (Python on Cloud Run with Neon), if PostGIS or Python becomes the priority.

The earlier Cloudflare migration plan for v1 (moving its images to R2 and its frontend to Pages) is dropped: v1 stays as it is until v2 launches, then is retired.

Suggested order, each step as one or more PRs. Progress is tracked in [`ROADMAP.md`](ROADMAP.md).

1. Set up the new monorepo (pnpm workspaces: `apps/web`, `apps/api`, `packages/shared`), as a sibling folder of v1, and rename the v1 repo to where-was-that-v1 (done; archived only at launch, since archiving makes it read-only and would block v1 fixes).
2. Write the new API contract and schema as shared zod schemas: categories, users (profiles and avatars), friends, sharing, activity, notifications, invites, device-made ids for offline sync, and the plan limits module (free and paid).
3. Scaffold the backend and the web app: a Hono app on Workers, the React + Vite app served by the same Worker as static assets, Drizzle with D1 migrations, staging and production environments, Vitest, Playwright, error tracking, CI with a preview deploy per PR, and a pinned `cf` CLI version. From here, `main` deploys continuously to staging at beta.where-was-that.com.
4. Add auth with Better Auth: sessions, Google login, email verification, password reset and rate limits, and the account settings page (profile, sign-in settings and deleting the account).
5. Port the existing features (places, notes, images) onto the new schema, with custom categories in place of the fixed three, plan limits enforced in the API, address search on the place form, and browser-side image compression with uploads to R2 through the API, for place photos and avatars.
6. Add friends, invites and notifications, then view-only sharing and saved copies.
7. Build the dashboard, the activity feed, and the admin panel (including the plan field).
8. Add demo mode: seed data and demo friends, per-visitor demo accounts, the hourly cleanup job (rows and uploaded photos), Turnstile on demo creation, and converting a demo into a real account.
9. Redesign the frontend: brand tokens for light and dark mode, CSS Modules, the dashboard wireframe, and upgrade prompts at the plan limits.
10. Add offline mode: installable app, IndexedDB outbox for places and notes, sync (including the plan-limit hold), and downloadable map areas.
11. Launch: point where-was-that.com at v2, then retire Firebase, the Cloud Function, Atlas, GCS and the api-proxy Worker, archive the where-was-that-v1 repo, and consolidate the Google Cloud projects.
12. When charging starts: Stripe Checkout, the Customer Portal, webhooks that set the plan, and pricing, terms, refunds and sales tax.

Decisions:

| Question | Decision |
| --- | --- |
| Priority | Best product over showcasing a language |
| Architecture | Option 3: TypeScript throughout. One Worker serves the React app and the Hono API on one origin (`where-was-that.com/api`); D1 via Drizzle; images on R2 |
| Auth | Better Auth: sessions in D1 behind an httpOnly `__Host-` cookie (no localStorage), PBKDF2 at 600k iterations in JavaScript (`@noble/hashes`; Cloudflare caps Web Crypto at 100k), Google login with PKCE |
| Email flows | At launch: email verification and password reset through Resend; friend lookup by email matches verified addresses only |
| Paid tier | Free: up to 50 places and 3 custom categories. Paid: unlimited. Limits are checked in the API with a count query, so no counter columns are needed. Saved copies of friends' places count toward the 50; places shared with you don't. If a paid plan lapses, nothing is deleted or hidden; only adding past the limits is blocked. Offline places that would sync past the limit wait in the outbox with an upgrade prompt, and the app warns before saving offline once the limit is reached |
| Payments | The launch builds the seams only: plan limits defined once in `packages/shared`, the `plan` column, upgrade prompts ("coming soon"), an empty billing area in the API, and a plan field in the admin panel (see Plans and payments). Stripe Checkout, the Customer Portal (which handles cancellation), webhooks and Better Auth's Stripe plugin come when charging starts, along with pricing, terms, refunds and sales tax |
| Demo mode | A private, temporary account per visitor, pre-filled with sample places, photos, notes and demo friends, with every feature unlocked. Walled off from real users. Deleted after 24 hours, unless the visitor creates an account to keep it: their own additions stay, the sample data and demo friends go, and the plan becomes free |
| Styling | CSS Modules, with brand tokens as CSS custom properties |
| Frontend state | No Redux (v1 used Redux Toolkit): TanStack Query for API data, the URL for filters and the open place, component state and small contexts for the rest, Dexie for offline data. See Frontend state |
| Font | Atkinson Hyperlegible Next for headings and text, self-hosted (see Brand kit) |
| Repo | New monorepo (pnpm workspaces: apps/web, apps/api, packages/shared, named `@wwt/*`; the pnpm version pinned through corepack and `packageManager`); the v1 repo renamed where-was-that-v1 now and archived at launch |
| Environments | Staging and production, each with its own Worker and D1 database, as modes of `cloudflare.config.ts` (see Environments); a preview deploy for every PR. Until launch, `main` deploys staging to `beta.where-was-that.com`; at launch, `dev` deploys staging there and `main` deploys production to the apex, with beta behind Cloudflare Access |
| Testing | Vitest 5 for unit and API tests, one version for the workspace through the pnpm catalog (API tests run in the Workers runtime against a local D1, through `@cloudflare/vitest-plugin`; the Vitest 5 deferral logged 2026-12-18 was resolved by Dependabot's upgrade on 2026-12-20), React component tests with Testing Library in jsdom, plus Playwright end-to-end tests in Chrome and in WebKit on an iPhone profile, against a production build served locally by `vite preview` (real headers, local bindings). Smoke tests cover the app, the API and the hardening now; tests of signed-in pages sign up a new user and open a real verification link, signed with the local Worker's secret, so the Worker has no test-only way in (`e2e/test-user.ts`); v1's user journey (from its `feature/playwright-e2e` branch: sign up, log in, add a place with a photo, delete it, delete the account) is one test, `e2e/journey.spec.ts`, which also checks that the photo is gone and the old login no longer works. All run in CI on every PR |
| Contract formats | Set in `packages/shared` and used in every API request and response. Ids: lowercase UUIDv7, made with the `uuid` package, on the device for offline captures and by the API otherwise. Moments: ISO 8601 strings in UTC (`Z`, no offsets), as `Date#toISOString()` writes them, so they sort as strings. Calendar days, such as the visit date: `YYYY-MM-DD`. Pins: `lat` and `lng` in decimal degrees. D1 stores each in the same form, so rows map to JSON without conversion: ids as text; moments as ISO 8601 text, with `created_at` filled in by SQLite as `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`; calendar days as text; pins as `real`; booleans as 0 or 1. Better Auth's Drizzle adapter reads and writes ISO text date columns too. Errors: every error response is `{ error: { code, message } }`, with a snake\_case `code` for code to match on and a `message` for people |
| Cloudflare tooling | The `cf` CLI (pinned exactly) with `cloudflare.config.ts` in `apps/web`, and Cloudflare's Vite plugin v2: `vite dev` runs the app and the Worker in workerd on one origin, `vite build` writes `.cloudflare/output`, `cf deploy --prebuilt` deploys it, and `cf d1 migrations` applies D1 migrations (`cf deploy` doesn't). Not wrangler: the Vite plugin v2 reads only `cloudflare.config.ts`, wrangler can't deploy its builds, and the 1.x plugin that still reads `wrangler.jsonc` bundles an older runtime than the compatibility date. Wrangler isn't deprecated, but new tooling targets `cf`. Chosen 2026-12-19, reversing the deferral logged 2026-12-18; `cf` 1.0 and the plugin's 2.0 date from 2026-12-08, hence the exact pins |
| Monitoring | Yes, at launch: Workers Logs for request logs and Workers Issues for errors, with browser errors reported through the API (see Monitoring) |
| Account settings | At launch: display name, username (changeable any time), avatar, email, password, Google link, and deleting the account, which is immediate. See Account settings |
| Avatars | Initials on a brand-colored circle by default; an uploaded photo, cropped square, shown in a circle |
| Admin panel | At launch: list and search users, change plans, send password resets, delete users. Admins are made by a command, not in the panel (see Admin panel) |
| Address search | At launch: autocomplete on the place form through Geoapify, called from the API so its key stays server-side. It also gives the address for "Use my location". See Places and notes |
| Cutover | v1 stays live until v2 reaches rough parity; v2's staging deploys continuously to beta.where-was-that.com; then where-was-that.com switches to v2's production and v1 infrastructure is retired |
| Logo | The sunset pin, with a round badge for larger spots, as SVGs with a one-page usage guide (see Brand kit) |
| Color modes | Light and dark at launch, via semantic tokens, following the device setting |
| Existing users and data | Start fresh (no active users) |
| Friend permissions on shared places | View only at launch |
| Saving a shared place | A friend can save a copy into their own collection |
| Approximate locations | No: a share always shows the exact pin |
| Always-on database | Not needed: D1 doesn't suspend when idle |
| Share with groups | Individual friends only; groups maybe after launch |
| Share a whole category | After launch |
| Unfriending | Revokes existing shares |
| Welcome friend | Every new account, demo accounts included, starts friends with a system account for Michael, the founder, which shares a few of his favorite places. It can be unfriended but not added back |
| Notifications | In-app only, no email |
| Categories | Users can add and rename categories; each keeps its own page. Free tier: 3 custom categories beyond the three defaults; paid: unlimited |
| Deleting a category | Blocked until it's empty; the three defaults can never be deleted |
| Dashboard | Map first: the map fills the screen, with places, friends and activity in a panel (see Brand kit) |
| Offline | Add places and notes with no signal; they sync when back online |
| Offline maps | Yes: downloadable map areas |

Open questions:

No open questions remain.

## Deferred decisions

| Decision | For now | Revisit when | Why |
| --- | --- | --- | --- |
| TypeScript 7 (the native compiler) | TypeScript 6.0.x, pinned once in the pnpm catalog (`pnpm-workspace.yaml`) | typescript-eslint supports TypeScript 7 | typescript-eslint 8.76 supports TypeScript below 6.1, and type-aware lint rules (such as no-floating-promises) are worth more than a faster compiler at this size. Logged 2026-12-15 |
| Data export | Not offered at launch | Users ask for it | Users can see all their own data in the app; a download of places, notes and photos is extra work with no demand yet. Logged 2026-12-18 |
| Listing and cancelling unused invite links | Not offered: a link lapses after 14 days | People ask for it, or links get misused | A link sent to the wrong person makes a friend who sees nothing until a place is shared, and can be unfriended or blocked. Logged 2026-12-26 |
| Re-adding the welcome friend | Not possible: the account can't be found and has no invite link | Users ask for it | Unfriending it is a deliberate choice, and a way back needs a special case in friend search or a settings toggle. Logged 2026-12-19 |
| Comped plans | The admin panel sets `users.plan` directly | Charging starts (step 12) | Once webhooks set the plan, a subscription ending would overwrite a plan an admin gave for free. The choices then are a flag the webhook leaves alone, or comping through Stripe (a 100% coupon) so every paid plan has a subscription. Nobody pays yet, so either can wait. Logged 2026-12-20 |
| Sentry | Workers Logs and Workers Issues only; browser errors reported through our API | Browser errors are hard to debug from minified stacks, or alerts and session details are needed | Cloudflare's tools need no account, no SDK in the bundle and no change to the CSP, and keep error data, which can include places, with the host we already trust. Sentry adds readable browser stacks (with private source map uploads), breadcrumbs and alerts, at the cost of a third party and about 25 KB in the app. Logged 2026-12-20 |
| Bot Fight Mode on `where-was-that.com` | Left on, zone-wide, as v1 has it. On v2's pages it injects an inline JavaScript-detections script that the CSP blocks (a console error only; its hash changes per request, so it can't be allowed) | Launch (step 11), when the zone becomes v2's alone, and before payment webhooks (step 12) | It can't be turned off for one hostname, and its JavaScript detections can't be turned off while it's on. It can also challenge requests no rule can exempt, such as Stripe's webhooks. v2's own defenses are rate limits and Turnstile. Logged 2026-12-19 |
| Community map and bios | Places are shared with friends only, and profiles have no bio | After launch, once there are enough users to fill a map. A bio only friends see could come sooner | It extends what sharing already does, but strangers seeing each other's places needs moderation, wider blocking and location safety first, and the map would look empty at launch. Nothing in the current design blocks it (Community map, below). Logged 2027-01-01 |
| Prettier on Markdown | Markdown is excluded from Prettier | Never, unless the docs move to generated tables | Prettier re-pads every table, which would turn small DESIGN.md edits into large diffs |

### Terms of use

Wanted before launch, and still to be worked out (logged 2027-01-01): terms people agree to when they sign up.

**Decided:** no explicit photos can be uploaded, and an account that breaks the rules can be terminated. Someone who breaks them gets a warning first, except for illegal content: that ends the account at once.

**To work out:**

- **The other rules,** such as illegal content, harassment, and photos someone has no right to share.
- **How people agree:** a checkbox, or a line by the button like the age one. It has to cover every way in: email sign-up, a first Google sign-in, keeping a demo, and demo accounts, which can upload photos without signing up. Whether to record which version someone agreed to, and when, and how to tell people about changes.
- **How we'd find out:** admins can't see anyone's photos, on purpose (Admin panel), and there's no way to report one. A friend who is shared a photo is the likely reporter. The least is a contact address in the terms; a Report button is more work, and the community map needs one anyway.
- **Warnings:** how one is sent (an email, by hand to start), whether the photo is removed at the same time (admins can't remove a single photo today), and how many someone gets.
- **What terminating means:** today an admin can only delete an account, for good and without telling the person, who could sign up again. Suspending, a notice, or blocking the email may be needed.
- **Legal duties,** to check with the lawyer who reads the privacy policy: what has to be reported or kept when content is illegal, above all anything involving minors, and how copyright complaints are handled.

### Community map

An idea for after launch, not yet a decided design (logged 2027-01-01): people can choose to publish single places to a map every signed-in user can see, and can become friends with people they find there, through a short bio page.

**What it changes:** today nobody can browse users, and a place is seen only by friends its owner picked (Friends and sharing). This opens both, for people who opt in.

**What it needs beyond today's sharing:**

- **Moderation:** reporting places and bios, admin takedown, and content rules. Michael would handle the reports.
- **Blocking anyone:** today only a friend, or someone who sent a request, can be blocked. A block would also hide public places and bios in both directions.
- **Location safety:** friends always get the exact pin. Publishing should offer an approximate one, and warn about homes and fragile spots.
- **No publishing of saved copies:** otherwise a friend's private place could be made public by someone else. `copied_from_place_id` clears when the original is deleted, so this needs a permanent marker.
- **A map that scales:** loading by visible area, with nearby pins grouped.
- **The privacy policy**, updated in the same PRs.

**Build order**, each step one or more PRs:

1. Bios, seen by friends only.
2. Blocking anyone, reporting and admin takedown.
3. Publishing a place: off to start, one place at a time, never with its notes.
4. The community map, for signed-in users only. Demo accounts can't publish.
5. Public bios, with "Add friend".

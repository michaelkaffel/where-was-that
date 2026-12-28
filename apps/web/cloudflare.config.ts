// The one Worker: it serves the React app as static assets and the Hono API
// (apps/api) under /api/*. Read by the cf CLI and the Cloudflare Vite plugin.
// Docs: https://developers.cloudflare.com/cf/projects/cloudflare-config/
// After changing this file, run `pnpm --filter @wwt/web cf-typegen` and commit
// .cloudflare/types; `pnpm typecheck` fails while they're stale.
import { bindings, defineConfig, triggers } from 'cf/config';
import * as entrypoint from '../api/src/worker.ts' with { type: 'cf-worker' };

/**
 * One environment per mode (DESIGN.md, Environments). Vite picks the mode:
 * `development` for `vite` (dev), `production` for `vite build`, and `test`
 * for Vitest; pass `--mode staging` for staging. A deploy uses the mode its
 * build recorded.
 *
 * Each environment has its own Worker and its own D1 database. The db:migrate
 * scripts in package.json repeat these database ids. Local dev and tests use
 * a placeholder id: their database exists only in local state.
 *
 * `domains` are the custom domains a deploy attaches (DNS and certificate
 * included). Until launch only staging has one; production takes
 * where-was-that.com at launch.
 *
 * Previews (`cf previews deploy`, one per PR) are builds of staging with
 * `isPreview` set. They run on the staging Worker's workers.dev preview URLs
 * but use their own database, so a PR's migrations never touch staging. Only
 * an environment with a `previewDatabaseId` can be previewed.
 */
type Environment = {
    workerName: string;
    databaseId: string;
    /**
     * The first of this environment's rate-limit namespace ids. Namespaces
     * are shared by every Worker on the account, so each environment gets
     * its own block and staging's counts never limit production. Previews
     * share staging's.
     */
    rateLimitNamespaceBase: number;
    /**
     * How email goes out: through Resend, or written to the log (local dev
     * and tests, so nothing leaves the machine).
     */
    emailDelivery: 'resend' | 'log';
    /** The private R2 bucket for the environment's uploaded photos. */
    photosBucket: string;
    domains?: string[];
    previewDatabaseId?: string;
    /** Previews' own bucket, as with their database. */
    previewPhotosBucket?: string;
};

const ENVIRONMENTS = {
    development: {
        workerName: 'where-was-that',
        databaseId: '00000000-0000-4000-8000-000000000000',
        rateLimitNamespaceBase: 1900,
        emailDelivery: 'log',
        photosBucket: 'where-was-that-photos-local',
    },
    test: {
        workerName: 'where-was-that',
        databaseId: '00000000-0000-4000-8000-000000000000',
        rateLimitNamespaceBase: 1900,
        emailDelivery: 'log',
        photosBucket: 'where-was-that-photos-local',
    },
    staging: {
        workerName: 'where-was-that-staging',
        databaseId: 'b970b864-ec85-4bec-a7af-813920d70be6',
        rateLimitNamespaceBase: 1100,
        emailDelivery: 'resend',
        photosBucket: 'where-was-that-photos-staging',
        domains: ['beta.where-was-that.com'],
        previewDatabaseId: '08338151-a995-416b-90d4-424a5b14c921',
        previewPhotosBucket: 'where-was-that-photos-preview',
    },
    production: {
        workerName: 'where-was-that',
        databaseId: '8c3e6747-7eca-447d-aeca-6c9933e5f34f',
        rateLimitNamespaceBase: 1000,
        emailDelivery: 'resend',
        photosBucket: 'where-was-that-photos',
    },
} satisfies Record<string, Environment>;

type Mode = keyof typeof ENVIRONMENTS;

/** A per-minute limiter in the environment's block of namespace ids. */
const rateLimiter = (environment: Environment, offset: number, limit: number) =>
    bindings.rateLimit({
        namespace: String(environment.rateLimitNamespaceBase + offset),
        simple: { limit, period: 60 },
    });

const isMode = (mode: string | undefined): mode is Mode =>
    mode !== undefined && Object.hasOwn(ENVIRONMENTS, mode);

export default defineConfig(({ mode, isPreview }) => {
    // cf's API commands (such as `cf d1 list`) evaluate this file without a
    // mode and read nothing from the Worker, so the local settings serve.
    // Any other unknown mode is a typo: fail rather than build or deploy
    // against the wrong database.
    const environment: Environment | null =
        mode === undefined
            ? ENVIRONMENTS.development
            : isMode(mode)
              ? ENVIRONMENTS[mode]
              : null;
    if (environment === null) {
        throw new Error(
            `Unknown mode "${mode}". Use one of: ${Object.keys(ENVIRONMENTS).join(', ')}.`,
        );
    }
    // A preview uses its own database and bucket, and must never fall back
    // to the environment's.
    let { databaseId, photosBucket } = environment;
    if (isPreview) {
        if (
            environment.previewDatabaseId === undefined ||
            environment.previewPhotosBucket === undefined
        ) {
            throw new Error(
                `Mode "${mode}" has no preview database and bucket. Previews are built with --mode staging.`,
            );
        }
        databaseId = environment.previewDatabaseId;
        photosBucket = environment.previewPhotosBucket;
    }

    return {
        worker: {
            name: environment.workerName,
            // The Workers runtime behavior this code is written against. Raise
            // it deliberately, after reading the changes it opts into.
            compatibilityDate: '2026-12-16',
            entrypoint,
            // With domains set, the workers.dev URL is off: the Worker is
            // served only where we say.
            domains: environment.domains,
            // Preview URLs (on workers.dev) stay on where previews are
            // possible, so each PR's preview gets an address.
            previewUrls: environment.previewDatabaseId !== undefined,
            // Hourly, on the hour: deletes expired demos (DESIGN.md, Demo
            // mode). A preview can't have a schedule: its deploy refuses one.
            triggers: isPreview
                ? undefined
                : [triggers.scheduled({ schedule: '0 * * * *' })],
            assets: {
                // Unknown paths get index.html, so client-side routes load the app.
                notFoundHandling: 'single-page-application',
                // The API answers its own paths, including its JSON 404s.
                runWorkerFirst: ['/api/*'],
            },
            // Workers Logs and Workers Issues (DESIGN.md, Monitoring): request
            // logs, and errors grouped from uncaught exceptions, 5xx responses
            // and console.error, browser reports included. Query strings are
            // kept out of the logs, as they can hold search text and places.
            observability: {
                logs: { enabled: true },
                issues: { enabled: true },
                redactQueryString: true,
            },
            env: {
                // The app's database. Its schema lives in apps/api/src/db and
                // its migrations in apps/api/migrations.
                DB: bindings.d1({ id: databaseId }),
                // The basemap (DESIGN.md, Maps): one large file of public map
                // data, so every environment reads the same bucket. Locally
                // it holds a small sample; see the map:local script.
                MAP_TILES: bindings.r2({ name: 'where-was-that-map' }),
                // Photos people upload (DESIGN.md, Image optimization), read
                // and written only through the API.
                PHOTOS: bindings.r2({ name: photosBucket }),
                // The built app's files. The API reads the welcome friend's
                // photos from them (apps/api/src/photos/storage.ts).
                ASSETS: bindings.assets(),
                // Signs session cookies and encrypts auth tokens. Set per
                // Worker with `cf workers secrets update`; previews get theirs
                // from CI (DESIGN.md, Environments: Secrets). Locally it
                // comes from the git-ignored apps/web/.dev.vars (see
                // .dev.vars.example).
                BETTER_AUTH_SECRET: bindings.secret(),
                // Email (DESIGN.md, Authentication: Email). The Resend key
                // is a secret like BETTER_AUTH_SECRET, needed where delivery
                // is `resend`; the sender is on the verified
                // where-was-that.com domain, shared with v1.
                EMAIL_DELIVERY: bindings.text(environment.emailDelivery),
                EMAIL_FROM: bindings.text(
                    'Where Was That <noreply@where-was-that.com>',
                ),
                RESEND_API_KEY: bindings.secret(),
                // v2's Google OAuth client (DESIGN.md, Authentication). Both
                // are optional: a Worker without them has no Google login,
                // as PR previews, whose addresses Google can't return to.
                GOOGLE_CLIENT_ID: bindings.secret(),
                GOOGLE_CLIENT_SECRET: bindings.secret(),
                // Address search (DESIGN.md, Places and notes). A Worker
                // without it has none; the map still sets a pin.
                GEOAPIFY_API_KEY: bindings.secret(),
                // Turnstile's secret key, which checks that a person is
                // asking for a demo (DESIGN.md, Demo mode). Without it, no
                // demos. Its site key is in src/demo/turnstile.ts.
                TURNSTILE_SECRET_KEY: bindings.secret(),
                // Rate limits (DESIGN.md, Authentication: Rate limits), per
                // minute and per Cloudflare location, counted in
                // apps/api/src/http/rate-limit.ts.
                // Each caller (IP) on the auth endpoints that hash a
                // password, send an email or reveal an account.
                AUTH_RATE_LIMIT: rateLimiter(environment, 1, 10),
                // Each account aimed at (email or username) on those.
                ACCOUNT_RATE_LIMIT: rateLimiter(environment, 2, 5),
                // Each caller on /api/client-errors.
                CLIENT_ERRORS_RATE_LIMIT: rateLimiter(environment, 3, 10),
                // Each user's photo uploads.
                PHOTO_RATE_LIMIT: rateLimiter(environment, 4, 20),
                // Each user's address lookups.
                ADDRESS_RATE_LIMIT: rateLimiter(environment, 5, 40),
                // Each caller looking at invite links.
                INVITE_RATE_LIMIT: rateLimiter(environment, 6, 30),
                // Each caller starting demos.
                DEMO_RATE_LIMIT: rateLimiter(environment, 7, 5),
            },
        },
    };
});

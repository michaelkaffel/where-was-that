// HTTP security headers, defined once (DESIGN.md, Request hardening). The
// API sets them on every response; the web build writes them to the static
// assets' `_headers` file, since assets are served without running the Worker.
// Also exported as `@wwt/shared/security` for the Vite config, which Node
// loads directly: keep this file free of imports.

/** Builds a Content-Security-Policy value from its directives. */
const csp = (directives: Record<string, string>): string =>
    Object.entries(directives)
        .map(([name, value]) => (value ? `${name} ${value}` : name))
        .join('; ');

/** Turnstile's script and the frame it opens (DESIGN.md, Demo mode). */
const TURNSTILE = 'https://challenges.cloudflare.com';

/**
 * The app's Content-Security-Policy: only our own scripts, styles, fonts and
 * connections, plus Turnstile's; nothing may frame the app. It starts strict and is loosened
 * one directive at a time when a feature needs it, with the reason in DESIGN.md.
 */
export const APP_CSP = csp({
    'default-src': "'self'",
    'script-src': `'self' ${TURNSTILE}`,
    'frame-src': TURNSTILE,
    'style-src': "'self'",
    'img-src': "'self' data: blob:",
    'font-src': "'self'",
    'connect-src': "'self'",
    'worker-src': "'self'",
    'manifest-src': "'self'",
    'object-src': "'none'",
    'base-uri': "'none'",
    'form-action': "'self'",
    'frame-ancestors': "'none'",
    // No upgrade-insecure-requests: everything loads from our own origin,
    // which HSTS already keeps on HTTPS, and WebKit applies it to localhost
    // too, which blanks the app in Safari on a local preview.
});

/** API responses are JSON: they may load nothing and be framed by nothing. */
export const API_CSP = csp({
    'default-src': "'none'",
    'frame-ancestors': "'none'",
});

/** Headers every response carries, app and API alike. */
export const BASE_SECURITY_HEADERS = {
    // Browsers must use the declared Content-Type, never guess one.
    'X-Content-Type-Options': 'nosniff',
    // Other sites see only our origin, never a page's path.
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    // HTTPS only, for a year; no preload list until the apex moves to v2.
    'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
    // Older browsers' version of frame-ancestors 'none'.
    'X-Frame-Options': 'DENY',
    // Our pages share no window with other sites' pages, and our files
    // can't be loaded by them.
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    // Geolocation (pins) and the camera (photos) for our own pages only;
    // everything else off. List only features browsers still recognize: an
    // unknown one (such as the retired browsing-topics) logs a console warning.
    'Permissions-Policy':
        'camera=(self), geolocation=(self), microphone=(), payment=(), usb=(), serial=(), bluetooth=()',
} as const;

/** Headers for the static app: the base set plus the app's CSP. */
export const APP_SECURITY_HEADERS = {
    ...BASE_SECURITY_HEADERS,
    'Content-Security-Policy': APP_CSP,
} as const;

/**
 * Headers for API responses: the base set, the API's CSP, and no caching,
 * since responses hold one user's data.
 */
export const API_SECURITY_HEADERS = {
    ...BASE_SECURITY_HEADERS,
    'Content-Security-Policy': API_CSP,
    'Cache-Control': 'no-store',
} as const;

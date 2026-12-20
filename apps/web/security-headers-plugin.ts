// Its own entry point: Vite loads this config through Node, which can run
// security.ts (no imports) but not the package's index.
import { APP_SECURITY_HEADERS } from '@wwt/shared/security';
import type { Plugin } from 'vite';

/**
 * The static assets' `_headers` file: the app's security headers on every
 * path. Cloudflare serves the app's files without running the Worker, so
 * these headers come from this file, and the API sets the same base set
 * itself. Built from @wwt/shared so the two can't drift apart.
 */
export const headersFile = (): string =>
    [
        '/*',
        ...Object.entries(APP_SECURITY_HEADERS).map(
            ([name, value]) => `  ${name}: ${value}`,
        ),
        '',
    ].join('\n');

/**
 * Writes `_headers` into the client build. Builds only: in `vite dev`, Vite's
 * inline scripts (hot reload, React Refresh) would break this CSP, so dev runs
 * without it and `vite preview` checks the real thing.
 */
export const securityHeaders = (): Plugin => ({
    name: 'wwt:security-headers',
    apply: 'build',
    generateBundle() {
        if (this.environment.name !== 'client') return;
        this.emitFile({
            type: 'asset',
            fileName: '_headers',
            source: headersFile(),
        });
    },
});

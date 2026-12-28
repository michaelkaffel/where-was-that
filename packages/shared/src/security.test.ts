import { describe, expect, it } from 'vitest';
import {
    API_CSP,
    API_SECURITY_HEADERS,
    APP_CSP,
    APP_SECURITY_HEADERS,
    BASE_SECURITY_HEADERS,
} from './security';

const directives = (policy: string) =>
    new Map(
        policy.split('; ').map((directive) => {
            const [name = '', ...values] = directive.split(' ');
            return [name, values.join(' ')];
        }),
    );

describe('APP_CSP', () => {
    const policy = directives(APP_CSP);

    it('runs only our own scripts and Turnstile: no inline code or eval', () => {
        const turnstile = 'https://challenges.cloudflare.com';
        expect(policy.get('script-src')).toBe(`'self' ${turnstile}`);
        expect(policy.get('frame-src')).toBe(turnstile);
        expect(APP_CSP).not.toMatch(/unsafe-inline|unsafe-eval|\*/);
        // No other host, in any directive.
        expect(APP_CSP.replaceAll(turnstile, '')).not.toMatch(/https?:/);
    });

    it("can't be framed, and blocks plugins and <base> hijacking", () => {
        expect(policy.get('frame-ancestors')).toBe("'none'");
        expect(policy.get('object-src')).toBe("'none'");
        expect(policy.get('base-uri')).toBe("'none'");
    });

    it('sends forms and requests only to our own origin', () => {
        expect(policy.get('form-action')).toBe("'self'");
        expect(policy.get('connect-src')).toBe("'self'");
    });
});

describe('API_CSP', () => {
    it('lets JSON responses load nothing and be framed by nothing', () => {
        expect(API_CSP).toBe("default-src 'none'; frame-ancestors 'none'");
    });
});

describe('security header sets', () => {
    it('share the base headers', () => {
        for (const headers of [APP_SECURITY_HEADERS, API_SECURITY_HEADERS]) {
            expect(headers).toMatchObject(BASE_SECURITY_HEADERS);
        }
    });

    it('keep API responses out of caches', () => {
        expect(API_SECURITY_HEADERS['Cache-Control']).toBe('no-store');
    });

    it('allow only geolocation and the camera, on our own pages', () => {
        const allowed = BASE_SECURITY_HEADERS['Permissions-Policy']
            .split(', ')
            .filter((feature) => !feature.endsWith('=()'));
        expect(allowed).toEqual(['camera=(self)', 'geolocation=(self)']);
    });

    it('use header values a response can carry', () => {
        for (const value of Object.values(API_SECURITY_HEADERS)) {
            // Printable ASCII only: no line breaks to split a header.
            expect(value).toMatch(/^[\x20-\x7e]+$/);
        }
    });
});

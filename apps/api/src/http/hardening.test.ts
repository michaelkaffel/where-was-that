import {
    API_SECURITY_HEADERS,
    type ApiError,
    apiErrorSchema,
} from '@wwt/shared';
import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import app from '../index';
import {
    limitBodySize,
    MAX_BODY_BYTES,
    sameOriginOnly,
    securityHeaders,
} from './hardening';

// app.request() serves http://localhost, so that's the API's own origin here.
const OWN_ORIGIN = 'http://localhost';

const expectSecurityHeaders = (res: Response) => {
    for (const [name, value] of Object.entries(API_SECURITY_HEADERS)) {
        expect(res.headers.get(name), name).toBe(value);
    }
};

const errorCode = async (res: Response) =>
    apiErrorSchema.parse(await res.json()).error.code;

/** A POST as the app's own page sends it. */
const ownPost = (init: RequestInit = {}): RequestInit => ({
    method: 'POST',
    ...init,
    headers: {
        origin: OWN_ORIGIN,
        'sec-fetch-site': 'same-origin',
        'content-type': 'application/json',
        ...init.headers,
    },
});

describe('security headers', () => {
    it('are set on API responses', async () => {
        expectSecurityHeaders(await app.request('/api/health'));
    });

    it('are set on not-found responses', async () => {
        const res = await app.request('/api/nowhere');
        expect(res.status).toBe(404);
        expectSecurityHeaders(res);
    });

    it('are set on error responses', async () => {
        const failing = new Hono()
            .use(securityHeaders())
            .get('/boom', () => {
                throw new Error('boom');
            })
            .onError((_err, c) =>
                c.json<ApiError>(
                    { error: { code: 'internal_error', message: 'x' } },
                    500,
                ),
            );
        const res = await failing.request('/boom');
        expect(res.status).toBe(500);
        expectSecurityHeaders(res);
    });
});

describe('cross-origin requests that change data', () => {
    it('pass when they come from our own pages', async () => {
        // No POST routes yet, so passing the check means reaching the 404.
        const res = await app.request('/api/nowhere', ownPost());
        expect(res.status).toBe(404);
    });

    it('pass with only a matching Origin (no Sec-Fetch-Site)', async () => {
        const res = await app.request('/api/nowhere', {
            method: 'DELETE',
            headers: { origin: OWN_ORIGIN },
        });
        expect(res.status).toBe(404);
    });

    it.each([
        ['another origin', { origin: 'https://evil.example' }],
        ['a cross-site fetch', { 'sec-fetch-site': 'cross-site' }],
        [
            'a same-site fetch (a sibling subdomain)',
            { 'sec-fetch-site': 'same-site' },
        ],
        [
            'same-origin with a foreign Origin',
            { 'sec-fetch-site': 'same-origin', origin: 'https://evil.example' },
        ],
        ['no Origin or Sec-Fetch-Site', {}],
        ['an Origin of "null"', { origin: 'null' }],
    ])(
        'are refused from %s',
        async (_case, headers: Record<string, string>) => {
            for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
                const res = await app.request('/api/nowhere', {
                    method,
                    headers: { 'content-type': 'application/json', ...headers },
                    body: method === 'DELETE' ? undefined : '{}',
                });
                expect(res.status, method).toBe(403);
                expect(await errorCode(res)).toBe('cross_origin_request');
                expectSecurityHeaders(res);
            }
        },
    );

    it('are refused whatever the content type', async () => {
        for (const type of [
            'application/json',
            'text/plain',
            'application/x-www-form-urlencoded',
            'multipart/form-data; boundary=x',
        ]) {
            const res = await app.request('/api/nowhere', {
                method: 'POST',
                headers: {
                    origin: 'https://evil.example',
                    'content-type': type,
                },
                body: '{}',
            });
            expect(res.status, type).toBe(403);
        }
    });

    it("don't affect reads from anywhere", async () => {
        const res = await app.request('/api/health', {
            headers: {
                origin: 'https://evil.example',
                'sec-fetch-site': 'cross-site',
            },
        });
        expect(res.status).toBe(200);
    });
});

describe('request body size', () => {
    it('allows a body up to the limit', async () => {
        const res = await app.request(
            '/api/nowhere',
            ownPost({ body: 'x'.repeat(MAX_BODY_BYTES) }),
        );
        expect(res.status).toBe(404);
    });

    it('refuses a larger body by its Content-Length', async () => {
        const res = await app.request(
            '/api/nowhere',
            ownPost({ body: 'x'.repeat(MAX_BODY_BYTES + 1) }),
        );
        expect(res.status).toBe(413);
        expect(await errorCode(res)).toBe('payload_too_large');
        expectSecurityHeaders(res);
    });

    it('refuses a larger streamed body with no Content-Length', async () => {
        const chunk = new Uint8Array(16 * 1024);
        let sent = 0;
        const body = new ReadableStream<Uint8Array>({
            pull(controller) {
                if (sent > MAX_BODY_BYTES) return controller.close();
                sent += chunk.length;
                controller.enqueue(chunk);
            },
        });
        const res = await app.request(
            '/api/nowhere',
            ownPost({ body, duplex: 'half' } as RequestInit),
        );
        expect(res.status).toBe(413);
    });

    it('is checked only after the origin check', async () => {
        const res = await new Hono()
            .use(sameOriginOnly(), limitBodySize())
            .request('/x', {
                method: 'POST',
                headers: { origin: 'https://evil.example' },
                body: 'x'.repeat(MAX_BODY_BYTES + 1),
            });
        expect(res.status).toBe(403);
    });
});

import { apiErrorSchema } from '@wwt/shared';
import { env } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import app from '../index';

const report = {
    source: 'error',
    message: 'boom',
    stack: 'Error: boom\n    at a (/assets/index.js:1:2)',
    path: '/places',
};

let requests = 0;

/**
 * A POST as the app's own page sends it (see the same-origin check), each
 * from its own address, so these tests stay under the per-caller rate limit;
 * rate-limit.test.ts tests the limit itself.
 */
const post = (body: string, headers: Record<string, string> = {}) =>
    app.request(
        '/api/client-errors',
        {
            method: 'POST',
            body,
            headers: {
                origin: 'http://localhost',
                'sec-fetch-site': 'same-origin',
                'content-type': 'application/json',
                'cf-connecting-ip': `192.0.2.${++requests}`,
                ...headers,
            },
        },
        env,
    );

describe('POST /api/client-errors', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('logs the report as a BrowserError and answers 204', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await post(JSON.stringify(report));
        expect(res.status).toBe(204);

        expect(log).toHaveBeenCalledOnce();
        expect(log).toHaveBeenCalledWith(
            expect.objectContaining({
                name: 'BrowserError',
                message: 'boom',
                stack: report.stack,
            }),
            { source: 'error', path: '/places' },
        );
        const logged: unknown = log.mock.lastCall?.[0];
        expect(logged).toBeInstanceOf(Error);
    });

    it.each([
        ['an invalid report', JSON.stringify({ ...report, path: 'places' })],
        ['a body that is not JSON', 'not json'],
    ])('refuses %s with 400 and logs nothing', async (_name, body) => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await post(body);
        expect(res.status).toBe(400);
        expect(apiErrorSchema.parse(await res.json()).error.code).toBe(
            'invalid_request',
        );
        expect(log).not.toHaveBeenCalled();
    });

    it('refuses reports from other sites', async () => {
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const res = await post(JSON.stringify(report), {
            origin: 'https://attacker.example',
            'sec-fetch-site': 'cross-site',
        });
        expect(res.status).toBe(403);
        expect(log).not.toHaveBeenCalled();
    });
});

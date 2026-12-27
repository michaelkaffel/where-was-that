import { apiErrorSchema } from '@wwt/shared';
import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import app from '../index';
import { LIMITED_AUTH_PATHS } from './rate-limit';

// The limits come from apps/web/cloudflare.config.ts: 10 a minute per caller
// on the limited auth endpoints and on /api/client-errors, 5 a minute per
// account aimed at. Counts last for the whole file, so each test uses its own
// addresses and accounts. These use endpoints that hash no password, so they
// stay fast.

const MINUTE_MS = 60_000;
/** Longer than any one of these tests takes, even in CI. */
const ROOM_MS = 3_000;

// The local limiter starts every count again on the minute, by the clock. A
// test running across that moment would have its requests counted in two
// halves, and never reach the limit: near the end of a minute, wait it out.
beforeEach(async () => {
    const left = MINUTE_MS - (Date.now() % MINUTE_MS);
    if (left < ROOM_MS) {
        await new Promise((resolve) => setTimeout(resolve, left + 50));
    }
});

let ips = 0;
/** A caller address no other test uses. */
const freshIp = () => `203.0.113.${++ips}`;

let names = 0;
const freshName = () => `limit_${++names}`;

const post = async (path: string, body: unknown, ip: string) =>
    app.request(
        `http://localhost/api${path}`,
        {
            method: 'POST',
            body: JSON.stringify(body),
            headers: {
                origin: 'http://localhost',
                'sec-fetch-site': 'same-origin',
                'content-type': 'application/json',
                'cf-connecting-ip': ip,
            },
        },
        env,
    );

/** Sends `count` requests one after another and returns their statuses. */
const statuses = async (
    count: number,
    send: (i: number) => Response | Promise<Response>,
): Promise<number[]> => {
    const result: number[] = [];
    for (let i = 0; i < count; i++) result.push((await send(i)).status);
    return result;
};

const expectRateLimited = async (res: Response) => {
    expect(res.status).toBe(429);
    expect(res.headers.get('retry-after')).toBe('60');
    const body = apiErrorSchema.parse(await res.json());
    expect(body.error.code).toBe('rate_limited');
};

describe('auth rate limits', () => {
    it('allows each caller 10 attempts a minute, then answers 429', async () => {
        const ip = freshIp();
        const allowed = await statuses(10, () =>
            post('/auth/is-username-available', { username: freshName() }, ip),
        );
        expect(allowed).not.toContain(429);
        await expectRateLimited(
            await post(
                '/auth/is-username-available',
                { username: freshName() },
                ip,
            ),
        );
    });

    it('counts every limited endpoint together for a caller', async () => {
        const ip = freshIp();
        await statuses(5, () =>
            post('/auth/is-username-available', { username: freshName() }, ip),
        );
        await statuses(5, () =>
            post(
                '/auth/request-password-reset',
                { email: `${freshName()}@example.com` },
                ip,
            ),
        );
        await expectRateLimited(
            await post(
                '/auth/is-username-available',
                { username: freshName() },
                ip,
            ),
        );
    });

    it("doesn't limit other callers", async () => {
        const blocked = freshIp();
        await statuses(11, () =>
            post(
                '/auth/is-username-available',
                { username: freshName() },
                blocked,
            ),
        );
        const res = await post(
            '/auth/is-username-available',
            { username: freshName() },
            freshIp(),
        );
        expect(res.status).toBe(200);
    });

    it('allows 5 attempts a minute on one account, from any number of callers', async () => {
        const username = freshName();
        const allowed = await statuses(5, () =>
            post('/auth/is-username-available', { username }, freshIp()),
        );
        expect(allowed).not.toContain(429);
        await expectRateLimited(
            await post(
                '/auth/is-username-available',
                // The same account, however it's spelled.
                { username: ` ${username.toUpperCase()} ` },
                freshIp(),
            ),
        );
    });

    it('counts an account by its email too', async () => {
        const email = `${freshName()}@example.com`;
        await statuses(5, () =>
            post('/auth/request-password-reset', { email }, freshIp()),
        );
        await expectRateLimited(
            await post(
                '/auth/request-password-reset',
                { email: email.toUpperCase() },
                freshIp(),
            ),
        );
    });

    it("doesn't limit the endpoints that aren't listed", async () => {
        const ip = freshIp();
        const results = await statuses(15, () =>
            app.request(
                'http://localhost/api/auth/get-session',
                { headers: { 'cf-connecting-ip': ip } },
                env,
            ),
        );
        expect(results).not.toContain(429);
    });

    // If a Better Auth upgrade renamed one of these, its limit would quietly
    // stop applying; this catches it.
    it.each(LIMITED_AUTH_PATHS)(
        'limits a path Better Auth serves: %s',
        async (path) => {
            const res = await post(`/auth${path}`, {}, freshIp());
            expect(res.status).not.toBe(404);
            expect(res.status).toBeLessThan(500);
        },
    );
});

describe('client error report rate limit', () => {
    const report = { source: 'error', message: 'boom', path: '/' };

    it('allows each caller 10 reports a minute, then answers 429', async () => {
        // Each accepted report is logged; keep them out of the test output.
        const log = vi.spyOn(console, 'error').mockImplementation(() => {});
        const ip = freshIp();
        const allowed = await statuses(10, () =>
            post('/client-errors', report, ip),
        );
        expect(allowed).toEqual(Array<number>(10).fill(204));
        await expectRateLimited(await post('/client-errors', report, ip));
        expect(log).toHaveBeenCalledTimes(10);
        log.mockRestore();
    });
});

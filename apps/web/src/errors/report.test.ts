import { MAX_CLIENT_ERROR_REPORTS } from '@wwt/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reportClientError, resetErrorReporting } from './report';

const fetchMock = vi.fn<typeof fetch>();

const sentBodies = () =>
    fetchMock.mock.calls.map(
        ([, init]) =>
            JSON.parse(init?.body as string) as Record<string, unknown>,
    );

describe('reportClientError', () => {
    beforeEach(() => {
        fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
        vi.stubGlobal('fetch', fetchMock);
        window.history.pushState({}, '', '/places/123?search=my+secret+spot');
    });

    afterEach(() => {
        resetErrorReporting();
        fetchMock.mockReset();
        vi.unstubAllGlobals();
    });

    it('posts the error with the page path and no query string', async () => {
        const error = new TypeError('x is undefined');
        await reportClientError('error', error);

        expect(fetchMock).toHaveBeenCalledOnce();
        const [url, init] = fetchMock.mock.calls[0] ?? [];
        expect(url).toBe('/api/client-errors');
        expect(init?.method).toBe('POST');
        expect(sentBodies()[0]).toEqual({
            source: 'error',
            message: 'x is undefined',
            stack: error.stack,
            path: '/places/123',
        });
    });

    it('reports values that are not errors, such as rejected strings', async () => {
        await reportClientError('unhandledrejection', 'nope');
        expect(sentBodies()[0]).toMatchObject({
            source: 'unhandledrejection',
            message: 'nope',
        });
    });

    it('sends the same error once', async () => {
        const error = new Error('again');
        await reportClientError('error', error);
        await reportClientError('error', error);
        expect(fetchMock).toHaveBeenCalledOnce();
    });

    it(`sends at most ${MAX_CLIENT_ERROR_REPORTS} reports per page load`, async () => {
        for (let i = 0; i < MAX_CLIENT_ERROR_REPORTS + 5; i++) {
            await reportClientError('error', new Error(`error ${i}`));
        }
        expect(fetchMock).toHaveBeenCalledTimes(MAX_CLIENT_ERROR_REPORTS);
    });

    it('never throws, even when the request fails', async () => {
        fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
        await expect(
            reportClientError('error', new Error('offline')),
        ).resolves.toBeUndefined();
    });
});

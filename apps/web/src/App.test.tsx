import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import App from './App';

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const stubFetch = (response: () => Promise<Response>) => {
    vi.stubGlobal('fetch', vi.fn(response));
};

describe('App', () => {
    it('shows the app name', () => {
        stubFetch(() => new Promise<Response>(() => {}));
        render(<App />);
        expect(
            screen.getByRole('heading', { name: 'Where Was That' }),
        ).toBeTruthy();
    });

    it('reports a healthy API', async () => {
        stubFetch(() => Promise.resolve(Response.json({ status: 'ok' })));
        render(<App />);
        expect(await screen.findByText('API ok')).toBeTruthy();
    });

    it('reports an API error response', async () => {
        stubFetch(() => Promise.resolve(new Response(null, { status: 500 })));
        render(<App />);
        expect(await screen.findByText('API unavailable')).toBeTruthy();
    });

    it('reports an unreachable API', async () => {
        stubFetch(() => Promise.reject(new TypeError('Failed to fetch')));
        render(<App />);
        expect(await screen.findByText('API unavailable')).toBeTruthy();
    });
});

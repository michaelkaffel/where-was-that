import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, signedInUser, stubApi } from '../test/harness';

describe('Home', () => {
    it('shows the app name and a healthy API', async () => {
        stubApi();
        renderAt('/');
        expect(
            screen.getByRole('heading', { name: 'Where Was That' }),
        ).toBeTruthy();
        expect(await screen.findByText('API ok')).toBeTruthy();
    });

    it('reports an API error response', async () => {
        stubApi({ '/api/health': { status: 500 } });
        renderAt('/');
        expect(await screen.findByText('API unavailable')).toBeTruthy();
    });

    it('reports an unreachable API', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
        );
        renderAt('/');
        expect(await screen.findByText('API unavailable')).toBeTruthy();
        // Treated as signed out.
        expect(
            await screen.findByRole('link', { name: 'Sign in' }),
        ).toBeTruthy();
    });

    it('offers sign-in and sign-up when signed out', async () => {
        stubApi();
        renderAt('/');
        expect(
            await screen.findByRole('link', { name: 'Sign in' }),
        ).toBeTruthy();
        expect(
            screen.getByRole('link', { name: 'Create an account' }),
        ).toBeTruthy();
    });

    it('shows who is signed in, and signs out', async () => {
        let user: typeof signedInUser | null = signedInUser;
        const calls = stubApi({
            '/api/auth/get-session': () => ({
                body: user === null ? null : { session: {}, user },
            }),
            '/api/auth/sign-out': () => {
                user = null;
                return { body: { success: true } };
            },
        });
        renderAt('/');
        expect(
            await screen.findByText('Signed in as Sam Walker (@sam_walker)'),
        ).toBeTruthy();
        await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
        expect(
            await screen.findByRole('link', { name: 'Sign in' }),
        ).toBeTruthy();
        expect(calls.map((call) => call.path)).toContain('/api/auth/sign-out');
    });
});

describe('an unknown address', () => {
    it('shows the not-found page', () => {
        stubApi();
        renderAt('/no/such/page');
        expect(
            screen.getByRole('heading', { name: 'Page not found' }),
        ).toBeTruthy();
    });
});

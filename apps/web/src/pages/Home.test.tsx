import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, signedInUser, stubApi } from '../test/harness';

describe('Home', () => {
    it('doesn’t take an unreachable API for signed out', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
        );
        renderAt('/');
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /Couldn’t check whether you’re signed in/,
        );
        expect(screen.queryByRole('link', { name: 'Sign in' })).toBeNull();
    });

    it('says it is checking, and gives up on a stalled answer', async () => {
        const timeout = new AbortController();
        vi.spyOn(AbortSignal, 'timeout').mockReturnValue(timeout.signal);
        vi.stubGlobal(
            'fetch',
            vi.fn(
                (_input: unknown, init?: RequestInit) =>
                    new Promise((_resolve, reject) => {
                        init?.signal?.addEventListener('abort', () =>
                            reject(
                                new DOMException('Timed out', 'TimeoutError'),
                            ),
                        );
                    }),
            ),
        );
        renderAt('/');
        expect(screen.getByText('Checking your sign-in…')).toBeTruthy();
        timeout.abort();
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(screen.queryByText('Checking your sign-in…')).toBeNull();
    });

    it('tries a failed check again', async () => {
        let down = true;
        stubApi({
            '/api/auth/get-session': () =>
                down
                    ? { status: 500 }
                    : { body: { session: {}, user: signedInUser } },
        });
        renderAt('/');
        const retry = await screen.findByRole('button', { name: 'Try again' });
        await userEvent.click(retry);
        expect(await screen.findByRole('alert')).toBeTruthy();
        down = false;
        await userEvent.click(
            await screen.findByRole('button', { name: 'Try again' }),
        );
        expect(
            await screen.findByRole('button', {
                name: 'Account menu for Sam Walker',
            }),
        ).toBeTruthy();
        expect(screen.queryByRole('alert')).toBeNull();
    });

    it('offers sign-in, sign-up and the demo when signed out', async () => {
        stubApi();
        renderAt('/');
        const linksTo = async (name: string) =>
            (await screen.findAllByRole('link', { name })).map((link) =>
                link.getAttribute('href'),
            );
        expect(await linksTo('Sign in')).toEqual(['/sign-in']);
        // At the top, and again at the end.
        expect(await linksTo('Create a free account')).toEqual([
            '/sign-up',
            '/sign-up',
        ]);
        expect(
            screen.getAllByRole('button', { name: 'Try the demo' }),
        ).toHaveLength(2);
        expect(screen.getByText('Free for up to 50 places.')).toBeTruthy();
    });

    it('asks about the photo picked, once it has loaded', async () => {
        stubApi();
        renderAt('/');
        await screen.findByRole('link', { name: 'Sign in' });
        const question = screen.getByRole('heading', { level: 1 });
        expect(question.textContent).toBe(
            'Where was that campsite with the palm trees?',
        );
        const first = 'Photo of Garden Key, Dry Tortugas';
        expect(screen.getByAltText(first)).toBeTruthy();

        await userEvent.click(
            screen.getByRole('button', { name: 'mountain at sunrise' }),
        );
        expect(question.textContent).toBe(
            'Where was that mountain at sunrise?',
        );
        expect(screen.getByText('Oxbow Bend, Grand Teton')).toBeTruthy();
        // The old photo stays until there's another to show.
        expect(screen.getByAltText(first)).toBeTruthy();
        const next = document.querySelector('img[src*="oxbow-bend/display"]');
        if (next === null) throw new Error('No photo to load');
        fireEvent.load(next);
        expect(screen.getByAltText('Photo of Oxbow Bend, Grand Teton')).toBe(
            next,
        );
        expect(screen.queryByAltText(first)).toBeNull();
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

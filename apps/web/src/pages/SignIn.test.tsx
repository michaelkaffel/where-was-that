import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, signedInUser, stubApi } from '../test/harness';

const fillAndSubmit = async (
    email = 'sam@example.com',
    password = 'a long passphrase',
) => {
    await userEvent.type(await screen.findByLabelText('Email'), email);
    await userEvent.type(screen.getByLabelText('Password'), password);
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
};

describe('Sign in', () => {
    it('signs in and goes where the link asked', async () => {
        let user: typeof signedInUser | null = null;
        const calls = stubApi({
            '/api/auth/get-session': () => ({
                body: user === null ? null : { session: {}, user },
            }),
            '/api/auth/sign-in/email': () => {
                user = signedInUser;
                return { body: { user } };
            },
        });
        const router = renderAt('/sign-in?redirect=/places/123');
        await fillAndSubmit();
        await vi.waitFor(() =>
            expect(router.state.location.pathname).toBe('/places/123'),
        );
        expect(
            calls.find((c) => c.path === '/api/auth/sign-in/email')?.body,
        ).toEqual({
            email: 'sam@example.com',
            password: 'a long passphrase',
            callbackURL: '/verified',
        });
    });

    it('ignores a redirect to another site', async () => {
        stubApi({ '/api/auth/sign-in/email': { body: {} } });
        const router = renderAt('/sign-in?redirect=//evil.example');
        await fillAndSubmit();
        await vi.waitFor(() =>
            expect(router.state.location.pathname).toBe('/'),
        );
    });

    it('explains a wrong email or password', async () => {
        stubApi({
            '/api/auth/sign-in/email': {
                status: 401,
                body: { code: 'INVALID_EMAIL_OR_PASSWORD' },
            },
        });
        renderAt('/sign-in');
        await fillAndSubmit();
        expect((await screen.findByRole('alert')).textContent).toBe(
            'That email and password don’t match an account.',
        );
    });

    it('sends an unverified account to check its email', async () => {
        stubApi({
            '/api/auth/sign-in/email': {
                status: 403,
                body: { code: 'EMAIL_NOT_VERIFIED' },
            },
        });
        const router = renderAt('/sign-in');
        await fillAndSubmit('new@example.com');
        expect(
            await screen.findByRole('heading', { name: 'Check your email' }),
        ).toBeTruthy();
        expect(router.state.location.pathname).toBe('/check-email');
        expect(screen.getByText('new@example.com')).toBeTruthy();
        expect(screen.getByText(/We’ve sent you a new link/)).toBeTruthy();
    });

    it('explains the rate limit', async () => {
        stubApi({
            '/api/auth/sign-in/email': {
                status: 429,
                body: { error: { code: 'rate_limited' } },
            },
        });
        renderAt('/sign-in');
        await fillAndSubmit();
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /Too many attempts/,
        );
    });

    it('explains a failed Google sign-in', async () => {
        stubApi();
        renderAt('/sign-in?error=email_not_verified');
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /Google hasn’t verified that email/,
        );
    });

    it('moves on when already signed in', async () => {
        stubApi({}, signedInUser);
        const router = renderAt('/sign-in?redirect=/places/9');
        await vi.waitFor(() =>
            expect(router.state.location.pathname).toBe('/places/9'),
        );
    });
});

describe('Continue with Google', () => {
    it('goes to the address the API gives, keeping where to return', async () => {
        const assign = vi.fn();
        vi.stubGlobal('location', { ...window.location, assign });
        const calls = stubApi({
            '/api/auth/sign-in/social': {
                body: {
                    url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1',
                },
            },
        });
        renderAt('/sign-in?redirect=/places/1');
        await userEvent.click(
            await screen.findByRole('button', { name: /Continue with Google/ }),
        );
        await vi.waitFor(() =>
            expect(assign).toHaveBeenCalledWith(
                'https://accounts.google.com/o/oauth2/v2/auth?x=1',
            ),
        );
        expect(
            calls.find((c) => c.path === '/api/auth/sign-in/social')?.body,
        ).toMatchObject({
            provider: 'google',
            callbackURL: '/places/1',
            errorCallbackURL: '/sign-in',
        });
    });

    it('refuses to go anywhere but Google', async () => {
        const assign = vi.fn();
        vi.stubGlobal('location', { ...window.location, assign });
        stubApi({
            '/api/auth/sign-in/social': {
                body: { url: 'https://evil.example/' },
            },
        });
        renderAt('/sign-in');
        await userEvent.click(
            await screen.findByRole('button', { name: /Continue with Google/ }),
        );
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(assign).not.toHaveBeenCalled();
    });
});

import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, stubApi } from '../test/harness';

describe('Check your email', () => {
    it('sends the link again, then waits a minute', async () => {
        const calls = stubApi({
            '/api/auth/send-verification-email': { body: { status: true } },
        });
        renderAt('/check-email', {
            email: 'sam@example.com',
            reason: 'signed-up',
        });
        await userEvent.click(
            await screen.findByRole('button', { name: 'Send the link again' }),
        );
        expect(await screen.findByText('Sent. Check your inbox.')).toBeTruthy();
        expect(
            calls.find((c) => c.path === '/api/auth/send-verification-email')
                ?.body,
        ).toEqual({ email: 'sam@example.com', callbackURL: '/verified' });
        const button = screen.getByRole('button', { name: /Send again in/ });
        expect((button as HTMLButtonElement).disabled).toBe(true);
    });

    it('offers no resend without an address', async () => {
        stubApi();
        renderAt('/check-email');
        expect(
            await screen.findByText(/We sent a link to your email address/),
        ).toBeTruthy();
        expect(screen.queryByRole('button')).toBeNull();
    });
});

describe('Verified', () => {
    it('goes home when the link worked', async () => {
        stubApi();
        const router = renderAt('/verified');
        await vi.waitFor(() =>
            expect(router.state.location.pathname).toBe('/'),
        );
    });

    it('explains an expired link', async () => {
        stubApi();
        renderAt('/verified?error=TOKEN_EXPIRED');
        expect(
            await screen.findByRole('heading', {
                name: 'That link didn’t work',
            }),
        ).toBeTruthy();
    });
});

describe('Forgot password', () => {
    it('answers the same for any email, and asks for a link to the reset page', async () => {
        const calls = stubApi({
            '/api/auth/request-password-reset': { body: { status: true } },
        });
        renderAt('/forgot-password');
        await userEvent.type(
            await screen.findByLabelText('Email'),
            'Sam@Example.com',
        );
        await userEvent.click(
            screen.getByRole('button', { name: 'Send the link' }),
        );
        expect((await screen.findByRole('status')).textContent).toMatch(
            /If an account uses that email/,
        );
        expect(
            calls.find((c) => c.path === '/api/auth/request-password-reset')
                ?.body,
        ).toEqual({ email: 'sam@example.com', redirectTo: '/reset-password' });
    });
});

describe('Reset password', () => {
    const fill = async (password: string, confirm = password) => {
        await userEvent.type(
            await screen.findByLabelText('New password'),
            password,
        );
        await userEvent.type(screen.getByLabelText('Type it again'), confirm);
        await userEvent.click(
            screen.getByRole('button', { name: 'Set password' }),
        );
    };

    it('sets the new password with the link’s token', async () => {
        const calls = stubApi({
            '/api/auth/reset-password': { body: { status: true } },
        });
        renderAt('/reset-password?token=abc123');
        await fill('a brand new passphrase');
        expect(
            await screen.findByRole('heading', { name: 'Password changed' }),
        ).toBeTruthy();
        expect(
            calls.find((c) => c.path === '/api/auth/reset-password')?.body,
        ).toEqual({
            token: 'abc123',
            newPassword: 'a brand new passphrase',
        });
    });

    it('asks for matching passwords before sending', async () => {
        const calls = stubApi();
        renderAt('/reset-password?token=abc123');
        await fill('a brand new passphrase', 'something else');
        expect(
            await screen.findByText('The passwords don’t match.'),
        ).toBeTruthy();
        expect(calls.some((c) => c.path === '/api/auth/reset-password')).toBe(
            false,
        );
    });

    it('explains a link the API refused on arrival', async () => {
        stubApi();
        renderAt('/reset-password?error=INVALID_TOKEN');
        expect(
            await screen.findByRole('heading', {
                name: 'That link has expired',
            }),
        ).toBeTruthy();
    });

    it('explains a token that expired while the page was open', async () => {
        stubApi({
            '/api/auth/reset-password': {
                status: 400,
                body: { code: 'INVALID_TOKEN' },
            },
        });
        renderAt('/reset-password?token=old');
        await fill('a brand new passphrase');
        expect(
            await screen.findByRole('heading', {
                name: 'That link has expired',
            }),
        ).toBeTruthy();
    });
});

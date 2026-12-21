import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, stubApi } from '../test/harness';

const fill = async (fields: Partial<Record<string, string>> = {}) => {
    const values = {
        'Your name': 'Sam Walker',
        Username: 'Sam_Walker',
        Email: ' Sam@Example.com ',
        Password: 'a long passphrase',
        ...fields,
    };
    for (const [label, value] of Object.entries(values)) {
        if (value)
            await userEvent.type(await screen.findByLabelText(label), value);
    }
    await userEvent.click(
        screen.getByRole('button', { name: 'Create account' }),
    );
};

describe('Sign up', () => {
    it('creates the account and asks to check email', async () => {
        const calls = stubApi({
            '/api/auth/sign-up/email': { body: { status: 'check_email' } },
        });
        const router = renderAt('/sign-up');
        await fill();
        expect(
            await screen.findByRole('heading', { name: 'Check your email' }),
        ).toBeTruthy();
        expect(router.state.location.pathname).toBe('/check-email');
        expect(screen.getByText('sam@example.com')).toBeTruthy();
        expect(
            calls.find((c) => c.path === '/api/auth/sign-up/email')?.body,
        ).toEqual({
            name: 'Sam Walker',
            username: 'sam_walker',
            email: 'sam@example.com',
            password: 'a long passphrase',
            callbackURL: '/verified',
        });
    });

    it('checks each field before sending', async () => {
        const calls = stubApi();
        renderAt('/sign-up');
        await fill({
            Username: 'no spaces',
            Email: 'not-an-email',
            Password: 'short',
        });
        expect(
            await screen.findByText(/Use 3 to 30 lowercase letters/),
        ).toBeTruthy();
        expect(screen.getByText('Enter a valid email address.')).toBeTruthy();
        expect(screen.getByText('Use at least 8 characters')).toBeTruthy();
        expect(
            screen.getByLabelText('Username').getAttribute('aria-invalid'),
        ).toBe('true');
        expect(calls.some((c) => c.path === '/api/auth/sign-up/email')).toBe(
            false,
        );
    });

    it('marks a taken username on its field', async () => {
        stubApi({
            '/api/auth/sign-up/email': {
                status: 400,
                body: { code: 'USERNAME_IS_ALREADY_TAKEN' },
            },
        });
        renderAt('/sign-up');
        await fill();
        expect(
            await screen.findByText('That username is taken. Try another.'),
        ).toBeTruthy();
        expect(
            screen.getByLabelText('Username').getAttribute('aria-invalid'),
        ).toBe('true');
    });

    it('explains an unreachable API', async () => {
        stubApi();
        vi.stubGlobal(
            'fetch',
            vi.fn(() => Promise.reject(new TypeError('offline'))),
        );
        renderAt('/sign-up');
        await fill();
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /Couldn’t reach/,
        );
    });
});

import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderAt, type Replies, signedInUser, stubApi } from '../test/harness';

const demoUser = { ...signedInUser, name: 'Demo Explorer', isDemo: true };

const fill = async () => {
    for (const [label, value] of [
        ['Your name', 'Robin Reyes'],
        ['Username', 'Robin_R'],
        ['Email', 'robin@example.com'],
        ['Password', 'a long passphrase'],
    ] as const) {
        await userEvent.type(await screen.findByLabelText(label), value);
    }
    await userEvent.click(
        screen.getByRole('button', { name: 'Create account' }),
    );
};

const taken: Replies = {
    '/api/auth/keep-demo': {
        status: 400,
        body: { code: 'USERNAME_IS_ALREADY_TAKEN' },
    },
};

describe('Keeping a demo', () => {
    it.each(['/', '/settings'])('is offered in a demo at %s', async (path) => {
        stubApi({}, demoUser);
        const router = renderAt(path);
        await userEvent.click(
            await screen.findByRole('link', {
                name: 'Create an account to keep this',
            }),
        );
        expect(router.state.location.pathname).toBe('/keep-demo');
        expect(
            screen.getByRole('heading', { name: 'Keep your demo' }),
        ).toBeTruthy();
    });

    it('sends the fields, then asks to check email', async () => {
        const calls = stubApi(
            { '/api/auth/keep-demo': { body: { status: 'check_email' } } },
            demoUser,
        );
        renderAt('/keep-demo');
        await fill();
        expect(
            await screen.findByRole('heading', { name: 'Check your email' }),
        ).toBeTruthy();
        expect(screen.getByText('robin@example.com')).toBeTruthy();
        expect(
            calls.find((c) => c.path === '/api/auth/keep-demo')?.body,
        ).toEqual({
            name: 'Robin Reyes',
            username: 'robin_r',
            email: 'robin@example.com',
            password: 'a long passphrase',
        });

        // To fix the address, with the rest still filled in.
        await userEvent.click(screen.getByRole('button', { name: 'Go back' }));
        expect(screen.getByLabelText('Email')).toHaveProperty(
            'value',
            'robin@example.com',
        );
    });

    it('marks a taken username on its field', async () => {
        stubApi(taken, demoUser);
        renderAt('/keep-demo');
        await fill();
        expect(
            await screen.findByText('That username is taken. Try another.'),
        ).toBeTruthy();
    });

    it('asks Google to keep this demo, and to return here if it can’t', async () => {
        const calls = stubApi(
            { '/api/auth/sign-in/social': { status: 429, body: {} } },
            demoUser,
        );
        renderAt('/keep-demo');
        await userEvent.click(
            await screen.findByRole('button', { name: 'Continue with Google' }),
        );
        expect(await screen.findByRole('alert')).toBeTruthy();
        expect(
            calls.find((c) => c.path === '/api/auth/sign-in/social')?.body,
        ).toMatchObject({
            callbackURL: '/?kept=demo',
            errorCallbackURL: '/keep-demo',
            additionalData: { keepDemo: true },
        });
    });

    it('explains a link that didn’t work, in the demo or out of it', async () => {
        stubApi();
        renderAt('/keep-demo?error=DEMO_LINK');
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /expired or was already used/,
        );
        expect(screen.getByRole('link', { name: 'Sign in' })).toBeTruthy();
        expect(screen.queryByLabelText('Email')).toBeNull();
    });

    it('sends a real account home', async () => {
        stubApi({}, signedInUser);
        const router = renderAt('/keep-demo');
        await screen.findByRole('button', { name: /^Account menu/ });
        expect(router.state.location.pathname).toBe('/');
    });

    it('welcomes a kept demo', async () => {
        stubApi({}, signedInUser);
        renderAt('/?kept=demo');
        expect(await screen.findByText(/Your account is ready/)).toBeTruthy();
    });
});

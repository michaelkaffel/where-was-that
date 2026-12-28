import { newId } from '@wwt/shared';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderAt, signedInUser, stubApi } from '../test/harness';

const demoUser = { ...signedInUser, name: 'Demo Explorer', isDemo: true };

type Options = {
    callback: (token: string) => void;
    'error-callback': (code: string) => boolean;
};

const remove = vi.fn();
let answer: (options: Options) => void;

beforeEach(() => {
    remove.mockClear();
    answer = ({ callback }) => callback('a-token');
    window.turnstile = {
        render: (_container, options) => {
            // Later, as the real one does.
            setTimeout(() => answer(options));
            return 'widget-1';
        },
        remove,
    };
});

afterEach(() => {
    delete window.turnstile;
});

/** The first one: the landing page has another at its end. */
const demoButton = async () => {
    const [first] = await screen.findAllByRole('button', {
        name: 'Try the demo',
    });
    if (first === undefined) throw new Error('No demo button');
    return first;
};
const tryDemo = async () => userEvent.click(await demoButton());

describe('Try the demo', () => {
    it.each(['/', '/sign-in?redirect=/friends', '/sign-up'])(
        'starts one from %s, and lands on the dashboard',
        async (path) => {
            let user: typeof demoUser | null = null;
            const calls = stubApi({
                '/api/auth/get-session': () => ({
                    body: user === null ? null : { session: {}, user },
                }),
                '/api/auth/sign-in/demo': () => {
                    user = demoUser;
                    return { body: { status: 'started' } };
                },
            });
            const router = renderAt(path);
            await tryDemo();
            expect(
                await screen.findByText(/This is your own demo/),
            ).toBeTruthy();
            expect(router.state.location.pathname).toBe('/');
            expect(
                calls.find((c) => c.path === '/api/auth/sign-in/demo')?.body,
            ).toEqual({ token: 'a-token' });
            expect(remove).toHaveBeenCalledWith('widget-1');
        },
    );

    it('says when the check fails, and can be tried again', async () => {
        answer = (options) => options['error-callback']('110200');
        const calls = stubApi({ '/api/client-errors': { status: 204 } });
        renderAt('/');
        await tryDemo();
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /Couldn’t check that you’re a person/,
        );
        expect(calls.some((c) => c.path === '/api/auth/sign-in/demo')).toBe(
            false,
        );
        // With Turnstile's code, which says what went wrong.
        expect(
            calls.find((c) => c.path === '/api/client-errors')?.body,
        ).toMatchObject({
            source: 'handled',
            message: 'Turnstile: 110200',
            path: '/',
        });
        expect(await demoButton()).toHaveProperty('disabled', false);
    });

    it('explains a refusal', async () => {
        stubApi({
            '/api/auth/sign-in/demo': {
                status: 503,
                body: { code: 'DEMO_UNAVAILABLE' },
            },
        });
        renderAt('/');
        await tryDemo();
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /The demo isn’t available right now/,
        );
    });

    it('isn’t offered to someone signed in', async () => {
        stubApi({}, signedInUser);
        renderAt('/');
        await screen.findByRole('button', { name: /^Account menu/ });
        expect(
            screen.queryByRole('button', { name: 'Try the demo' }),
        ).toBeNull();
        expect(screen.queryByText(/This is your own demo/)).toBeNull();
        // Nor is who built the app: that's for visitors.
        expect(screen.queryByText(/Like this app/)).toBeNull();
    });
});

describe('in a demo', () => {
    it('the banner says who built the app, in a new tab', async () => {
        stubApi({}, demoUser);
        renderAt('/');
        const link = await screen.findByRole('link', {
            name: 'I build websites too',
        });
        expect(link.getAttribute('href')).toBe('https://downbyriverdev.com');
        expect(link.getAttribute('target')).toBe('_blank');
    });

    it('settings leave out email, password, Google and deleting', async () => {
        stubApi({}, demoUser);
        renderAt('/settings');
        expect(
            await screen.findByRole('heading', { name: 'Profile' }),
        ).toBeTruthy();
        expect(
            screen
                .getAllByRole('heading', { level: 2 })
                .map((heading) => heading.textContent),
        ).toEqual(['Profile', 'Blocked people']);
    });

    it('the friends page can’t add real people', async () => {
        stubApi({}, demoUser);
        renderAt('/friends');
        expect(
            await screen.findByText(/A demo can’t add real people/),
        ).toBeTruthy();
        expect(screen.queryByText('Invite someone')).toBeNull();
    });

    it('an invite link asks to leave the demo first', async () => {
        let user: typeof demoUser | null = demoUser;
        stubApi({
            '/api/auth/get-session': () => ({
                body: user === null ? null : { session: {}, user },
            }),
            '/api/auth/sign-out': () => {
                user = null;
                return { body: { success: true } };
            },
            '/api/invites/look': {
                body: {
                    inviter: {
                        id: newId(),
                        username: 'robin',
                        displayName: 'Robin',
                        avatarKey: null,
                    },
                    photo: null,
                },
            },
        });
        renderAt('/invite', { token: 'a'.repeat(43) });
        await userEvent.click(
            await screen.findByRole('button', { name: 'Leave the demo' }),
        );
        expect(
            await screen.findByRole('link', { name: 'Create an account' }),
        ).toBeTruthy();
    });
});

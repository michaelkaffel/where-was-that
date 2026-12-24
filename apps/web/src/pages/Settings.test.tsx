import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    type Call,
    type Replies,
    renderAt,
    signedInUser,
    stubApi,
} from '../test/harness';

// The account settings page against a stubbed API (DESIGN.md, Account
// settings). The API's own rules are tested in apps/api.

const PASSWORD_ROW = { id: 'row-password', providerId: 'credential' };
const GOOGLE_ROW = { id: 'row-google', providerId: 'google' };

/** Signed in, with these ways to sign in. */
const open = (methods = [PASSWORD_ROW], replies: Replies = {}): Call[] =>
    stubApi(
        { '/api/auth/list-accounts': { body: methods }, ...replies },
        signedInUser,
    );

const section = async (name: string) =>
    within(await screen.findByRole('region', { name }));

const bodyOf = (calls: Call[], path: string) =>
    calls.find((call) => call.path === path)?.body;

vi.mock('../photos/compress', () => ({
    compressAvatar: (file: File) =>
        file.type === 'image/jpeg'
            ? Promise.resolve(new Blob(['square']))
            : Promise.reject(new Error('Unreadable')),
}));

describe('Settings', () => {
    it('sends a signed-out visitor to sign in, and back here after', async () => {
        stubApi();
        const router = renderAt('/settings?google=linked');
        await vi.waitFor(() =>
            expect(router.state.location.pathname).toBe('/sign-in'),
        );
        expect(router.state.location.search).toBe(
            `?redirect=${encodeURIComponent('/settings?google=linked')}`,
        );
    });

    it('stays here when the sign-in check fails, and loads on a retry', async () => {
        let down = true;
        open([PASSWORD_ROW], {
            '/api/auth/get-session': () =>
                down
                    ? { status: 503 }
                    : { body: { session: {}, user: signedInUser } },
        });
        const router = renderAt('/settings');
        const retry = await screen.findByRole('button', { name: 'Try again' });
        expect(router.state.location.pathname).toBe('/settings');
        down = false;
        await userEvent.click(retry);
        expect(await section('Profile')).toBeTruthy();
    });

    describe('photo', () => {
        const AVATAR = '/api/users/me/avatar';
        const choose = async (type = 'image/jpeg') => {
            const profile = await section('Profile');
            await userEvent
                .setup({ applyAccept: false })
                .upload(
                    profile.getByLabelText('Photo file'),
                    new File(['x'], 'photo', { type }),
                );
        };
        const photos = () =>
            [...document.querySelectorAll('img')].map((image) =>
                image.getAttribute('src'),
            );

        it('starts as initials, and a new one shows everywhere at once', async () => {
            let avatarKey: string | null = null;
            open([PASSWORD_ROW], {
                '/api/auth/get-session': () => ({
                    body: { session: {}, user: { ...signedInUser, avatarKey } },
                }),
                [AVATAR]: (_body, method) => {
                    avatarKey = method === 'PUT' ? 'photos/me/avatar-1' : null;
                    return { body: { avatarKey } };
                },
            });
            renderAt('/settings');
            const profile = await section('Profile');
            expect(profile.getByText('SW')).toBeTruthy();
            await choose();
            const remove = await profile.findByRole('button', {
                name: 'Remove photo',
            });
            const url = `/api/users/${signedInUser.id}/avatar?v=photos%2Fme%2Favatar-1`;
            // The header's and the section's.
            expect(photos()).toEqual([url, url]);
            await userEvent.click(remove);
            expect(await profile.findByText('SW')).toBeTruthy();
            expect(photos()).toEqual([]);
        });

        it('explains a file it can’t read, and a failed save', async () => {
            open([PASSWORD_ROW], {
                [AVATAR]: {
                    status: 429,
                    body: { error: { code: 'rate_limited', message: 'Wait' } },
                },
            });
            renderAt('/settings');
            const profile = await section('Profile');
            await choose('application/pdf');
            expect((await profile.findByRole('alert')).textContent).toMatch(
                /couldn’t be read as a photo/,
            );
            await choose();
            await vi.waitFor(() =>
                expect(profile.getByRole('alert').textContent).toMatch(
                    /^Too many attempts/,
                ),
            );
        });

        it('falls back to initials when the photo can’t load', async () => {
            open([PASSWORD_ROW], {
                '/api/auth/get-session': {
                    body: {
                        session: {},
                        user: { ...signedInUser, avatarKey: 'photos/me/gone' },
                    },
                },
            });
            renderAt('/settings');
            const profile = await section('Profile');
            expect(profile.queryByText('SW')).toBeNull();
            for (const image of document.querySelectorAll('img')) {
                fireEvent.error(image);
            }
            expect(profile.getByText('SW')).toBeTruthy();
        });
    });

    describe('profile', () => {
        it('saves only what changed', async () => {
            const calls = open([PASSWORD_ROW], {
                '/api/auth/update-user': { body: { status: true } },
            });
            renderAt('/settings');
            const profile = await section('Profile');
            const username = profile.getByLabelText('Username');
            await userEvent.clear(username);
            await userEvent.type(username, 'Trail.Sam');
            await userEvent.click(
                profile.getByRole('button', { name: 'Save profile' }),
            );
            expect(
                await profile.findByText('Your profile is saved.'),
            ).toBeTruthy();
            expect(bodyOf(calls, '/api/auth/update-user')).toEqual({
                username: 'trail.sam',
            });
        });

        it('checks the fields before sending', async () => {
            const calls = open();
            renderAt('/settings');
            const profile = await section('Profile');
            await userEvent.clear(profile.getByLabelText('Name'));
            await userEvent.click(
                profile.getByRole('button', { name: 'Save profile' }),
            );
            expect(profile.getByText('Use 1 to 50 characters.')).toBeTruthy();
            expect(bodyOf(calls, '/api/auth/update-user')).toBeUndefined();
        });

        it('explains a username that is taken', async () => {
            open([PASSWORD_ROW], {
                '/api/auth/update-user': {
                    status: 400,
                    body: { code: 'USERNAME_IS_ALREADY_TAKEN' },
                },
            });
            renderAt('/settings');
            const profile = await section('Profile');
            await userEvent.type(profile.getByLabelText('Username'), '2');
            await userEvent.click(
                profile.getByRole('button', { name: 'Save profile' }),
            );
            expect((await profile.findByRole('alert')).textContent).toBe(
                'That username is taken. Try another.',
            );
        });
    });

    describe('email', () => {
        it('starts a change that the current address approves', async () => {
            const calls = open([PASSWORD_ROW], {
                '/api/auth/change-email': { body: { status: true } },
            });
            renderAt('/settings');
            const email = await section('Email');
            await userEvent.type(
                email.getByLabelText('New email'),
                ' New@Example.com ',
            );
            await userEvent.click(
                email.getByRole('button', { name: 'Change email' }),
            );
            expect(
                await email.findByText(/We’ve sent a link to sam@example.com/),
            ).toBeTruthy();
            expect(bodyOf(calls, '/api/auth/change-email')).toEqual({
                newEmail: 'new@example.com',
                callbackURL: '/settings?email=link',
            });
        });

        it('refuses the current address without asking the API', async () => {
            const calls = open();
            renderAt('/settings');
            const email = await section('Email');
            await userEvent.type(
                email.getByLabelText('New email'),
                signedInUser.email,
            );
            await userEvent.click(
                email.getByRole('button', { name: 'Change email' }),
            );
            expect(email.getByText('That’s already your email.')).toBeTruthy();
            expect(bodyOf(calls, '/api/auth/change-email')).toBeUndefined();
        });

        describe('coming back from a link', () => {
            const PENDING = 'wwt.pendingEmail';
            /** A change this browser started `hoursAgo` hours ago. */
            const pending = (email: string, hoursAgo = 0) =>
                localStorage.setItem(
                    PENDING,
                    JSON.stringify({
                        email,
                        at: Date.now() - hoursAgo * 60 * 60 * 1000,
                    }),
                );
            const stored = () =>
                (
                    JSON.parse(localStorage.getItem(PENDING) ?? 'null') as {
                        email: string;
                    } | null
                )?.email ?? null;
            beforeEach(() => localStorage.clear());

            it('remembers the new address when the change starts', async () => {
                open([PASSWORD_ROW], {
                    '/api/auth/change-email': { body: { status: true } },
                });
                renderAt('/settings');
                const email = await section('Email');
                await userEvent.type(
                    email.getByLabelText('New email'),
                    'new@example.com',
                );
                await userEvent.click(
                    email.getByRole('button', { name: 'Change email' }),
                );
                await email.findByText(/We’ve sent a link/);
                expect(stored()).toBe('new@example.com');
            });

            it('after approving, points to the new address', async () => {
                pending('new@example.com');
                open();
                renderAt('/settings?email=link');
                expect(
                    await screen.findByText(
                        'Thanks for approving. We’ve sent a link to new@example.com: open it to finish the change.',
                    ),
                ).toBeTruthy();
                expect(stored()).toBe('new@example.com');
            });

            it('after confirming, says the email changed and forgets it', async () => {
                pending(signedInUser.email);
                open();
                renderAt('/settings?email=link');
                expect(
                    await screen.findByText(
                        `Your email is now ${signedInUser.email}.`,
                    ),
                ).toBeTruthy();
                await vi.waitFor(() => expect(stored()).toBeNull());
            });

            it('ignores a change started more than a day ago', async () => {
                pending('new@example.com', 25);
                open();
                renderAt('/settings?email=link');
                expect(
                    await screen.findByText(/If that was the approval link/),
                ).toBeTruthy();
                expect(stored()).toBeNull();
            });

            it('from another browser, fits either link', async () => {
                open();
                renderAt('/settings?email=link');
                expect(
                    await screen.findByText(
                        /If that was the approval link, check your new address/,
                    ),
                ).toBeTruthy();
            });
        });

        it('explains an expired link on the way back', async () => {
            open();
            renderAt('/settings?email=link&error=TOKEN_EXPIRED');
            expect((await screen.findByRole('alert')).textContent).toBe(
                'That link has expired. Start the change again.',
            );
        });
    });

    describe('password', () => {
        const fill = async (current: string) => {
            const password = await section('Password');
            await userEvent.type(
                password.getByLabelText('Current password'),
                current,
            );
            await userEvent.type(
                password.getByLabelText('New password'),
                'a brand new passphrase',
            );
            await userEvent.type(
                password.getByLabelText('Type the new password again'),
                'a brand new passphrase',
            );
            await userEvent.click(
                password.getByRole('button', { name: 'Change password' }),
            );
            return password;
        };

        it('changes it and signs out other devices', async () => {
            const calls = open([PASSWORD_ROW], {
                '/api/auth/change-password': { body: {} },
            });
            renderAt('/settings');
            const password = await fill('the old passphrase');
            expect(
                await password.findByText(/Your password is changed/),
            ).toBeTruthy();
            expect(bodyOf(calls, '/api/auth/change-password')).toEqual({
                currentPassword: 'the old passphrase',
                newPassword: 'a brand new passphrase',
                revokeOtherSessions: true,
            });
        });

        it('explains a wrong current password', async () => {
            open([PASSWORD_ROW], {
                '/api/auth/change-password': {
                    status: 400,
                    body: { code: 'INVALID_PASSWORD' },
                },
            });
            renderAt('/settings');
            const password = await fill('not it');
            expect((await password.findByRole('alert')).textContent).toBe(
                'That password isn’t right.',
            );
        });

        it('offers a Google-only account a link to set one', async () => {
            const calls = open([GOOGLE_ROW], {
                '/api/auth/request-password-reset': { body: { status: true } },
            });
            renderAt('/settings');
            const password = await section('Password');
            expect(password.queryByLabelText('Current password')).toBeNull();
            await userEvent.click(
                password.getByRole('button', { name: 'Email me a link' }),
            );
            expect(
                await password.findByText(
                    /We’ve sent a link to sam@example.com/,
                ),
            ).toBeTruthy();
            expect(bodyOf(calls, '/api/auth/request-password-reset')).toEqual({
                email: signedInUser.email,
                redirectTo: '/reset-password',
            });
        });
    });

    describe('Google', () => {
        it('links Google through Google, returning here', async () => {
            const assign = vi.fn();
            vi.stubGlobal('location', { ...window.location, assign });
            const calls = open([PASSWORD_ROW], {
                '/api/auth/link-social': {
                    body: { url: 'https://accounts.google.com/o/oauth2/x' },
                },
            });
            renderAt('/settings');
            const google = await section('Google');
            await userEvent.click(
                google.getByRole('button', { name: 'Link Google' }),
            );
            await vi.waitFor(() =>
                expect(assign).toHaveBeenCalledWith(
                    'https://accounts.google.com/o/oauth2/x',
                ),
            );
            expect(bodyOf(calls, '/api/auth/link-social')).toEqual({
                provider: 'google',
                callbackURL: '/settings?google=linked',
                errorCallbackURL: '/settings?google=failed',
            });
        });

        it('explains a Google account with another email', async () => {
            open();
            renderAt('/settings?google=failed&error=email_does_not_match');
            expect((await screen.findByRole('alert')).textContent).toMatch(
                /That Google account uses a different email/,
            );
        });

        it('unlinks by the link’s row id, then shows it unlinked', async () => {
            let methods = [PASSWORD_ROW, GOOGLE_ROW];
            const calls = stubApi(
                {
                    '/api/auth/list-accounts': () => ({ body: methods }),
                    '/api/auth/unlink-account': () => {
                        methods = [PASSWORD_ROW];
                        return { body: { status: true } };
                    },
                },
                signedInUser,
            );
            renderAt('/settings');
            const google = await section('Google');
            await userEvent.click(
                google.getByRole('button', { name: 'Unlink Google' }),
            );
            expect(
                await google.findByRole('button', { name: 'Link Google' }),
            ).toBeTruthy();
            expect(bodyOf(calls, '/api/auth/unlink-account')).toEqual({
                accountId: 'row-google',
            });
        });

        it('asks for a recent sign-in when the API wants one', async () => {
            open([PASSWORD_ROW, GOOGLE_ROW], {
                '/api/auth/unlink-account': {
                    status: 403,
                    body: { code: 'SESSION_NOT_FRESH' },
                },
            });
            renderAt('/settings');
            const google = await section('Google');
            await userEvent.click(
                google.getByRole('button', { name: 'Unlink Google' }),
            );
            expect((await google.findByRole('alert')).textContent).toMatch(
                /sign in again/,
            );
        });

        it('offers no unlink when Google is the only way to sign in', async () => {
            open([GOOGLE_ROW]);
            renderAt('/settings');
            const google = await section('Google');
            expect(google.queryByRole('button')).toBeNull();
            expect(google.getByText(/first add a password/)).toBeTruthy();
        });
    });

    describe('deleting the account', () => {
        it('needs the password and the typed word, then goes home', async () => {
            const calls = open([PASSWORD_ROW], {
                '/api/auth/delete-user': { body: { success: true } },
            });
            const router = renderAt('/settings');
            const danger = await section('Delete account');
            await userEvent.click(
                danger.getByRole('button', { name: 'Delete my account…' }),
            );
            const confirm = danger.getByRole('button', {
                name: 'Delete my account',
            });
            await userEvent.type(
                danger.getByLabelText('Your password'),
                'my passphrase',
            );
            expect((confirm as HTMLButtonElement).disabled).toBe(true);
            await userEvent.type(
                danger.getByLabelText('Type “delete” to confirm'),
                'Delete',
            );
            await userEvent.click(confirm);

            await vi.waitFor(() =>
                expect(router.state.location.pathname).toBe('/'),
            );
            expect(
                await screen.findByText(
                    'Your account and everything in it have been deleted.',
                ),
            ).toBeTruthy();
            expect(bodyOf(calls, '/api/auth/delete-user')).toEqual({
                password: 'my passphrase',
            });
        });

        it('sends a Google-only account to sign in with Google again first', async () => {
            const assign = vi.fn();
            vi.stubGlobal('location', { ...window.location, assign });
            const calls = open([GOOGLE_ROW], {
                '/api/auth/sign-in/social': {
                    body: { url: 'https://accounts.google.com/o/oauth2/x' },
                },
            });
            renderAt('/settings');
            const danger = await section('Delete account');
            await userEvent.click(
                danger.getByRole('button', { name: 'Delete my account…' }),
            );
            expect(danger.queryByLabelText('Your password')).toBeNull();
            await userEvent.click(
                danger.getByRole('button', {
                    name: 'Sign in with Google again',
                }),
            );
            await vi.waitFor(() => expect(assign).toHaveBeenCalled());
            expect(bodyOf(calls, '/api/auth/sign-in/social')).toMatchObject({
                provider: 'google',
                callbackURL: '/settings?reauth=delete',
            });
        });

        it('deletes a Google-only account without a password once back', async () => {
            const calls = open([GOOGLE_ROW], {
                '/api/auth/delete-user': { body: { success: true } },
            });
            const router = renderAt('/settings?reauth=delete');
            const danger = await section('Delete account');
            await userEvent.type(
                danger.getByLabelText('Type “delete” to confirm'),
                'delete',
            );
            await userEvent.click(
                danger.getByRole('button', { name: 'Delete my account' }),
            );
            await vi.waitFor(() =>
                expect(router.state.location.pathname).toBe('/'),
            );
            expect(bodyOf(calls, '/api/auth/delete-user')).toEqual({});
        });

        it('explains a sign-in that is no longer recent', async () => {
            open([GOOGLE_ROW], {
                '/api/auth/delete-user': {
                    status: 400,
                    body: { code: 'SESSION_EXPIRED' },
                },
            });
            renderAt('/settings?reauth=delete');
            const danger = await section('Delete account');
            await userEvent.type(
                danger.getByLabelText('Type “delete” to confirm'),
                'delete',
            );
            await userEvent.click(
                danger.getByRole('button', { name: 'Delete my account' }),
            );
            expect((await danger.findByRole('alert')).textContent).toMatch(
                /sign in again/,
            );
        });
    });
});

import { newId } from '@wwt/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import {
    readPendingInvite,
    rememberPendingInvite,
} from '../friends/pending-invite';
import { renderAt, type Replies, signedInUser, stubApi } from '../test/harness';

// Making an invite link, and the page it opens, against a stubbed API.

const TOKEN = 'a'.repeat(43);
const inviter = {
    id: newId(),
    username: 'alex_r',
    displayName: 'Alex Rivers',
    avatarKey: 'photos/x/avatar-y',
};
const PHOTO = 'data:image/webp;base64,AAAA';
const details = { body: { inviter, photo: PHOTO } };

const refusal = (status: number, code: string) => ({
    status,
    body: { error: { code, message: 'Refused' } },
});

const open = (
    replies: Replies,
    user: typeof signedInUser | null,
    path = '/invite',
) => {
    const calls = stubApi({ '/api/invites/look': details, ...replies }, user);
    return { calls, router: renderAt(path) };
};
const click = async (name: string) =>
    userEvent.click(await screen.findByRole('button', { name }));
const heading = (name: string) =>
    screen.findByRole('heading', { level: 1, name });

beforeEach(() => localStorage.clear());

describe('an invite link', () => {
    it('keeps its token out of the address, and sends new people to sign up', async () => {
        const { calls, router } = open({}, null);
        await router.navigate(`/invite#${TOKEN}`);
        await heading('Alex Rivers invited you');
        expect(document.querySelector('img')?.getAttribute('src')).toBe(PHOTO);
        expect(router.state.location.hash).toBe('');
        expect(readPendingInvite()).toBe(TOKEN);
        expect(
            calls.find(({ path }) => path === '/api/invites/look')?.body,
        ).toEqual({ token: TOKEN });
        expect(
            screen
                .getByRole('link', { name: 'Create an account' })
                .getAttribute('href'),
        ).toBe('/sign-up?redirect=%2Finvite');
        expect(
            screen.getByRole('link', { name: 'Sign in' }).getAttribute('href'),
        ).toBe('/sign-in?redirect=%2Finvite');
        expect(
            screen.queryByRole('button', { name: 'Become friends' }),
        ).toBeNull();
    });

    it('is picked up again after confirming an email', async () => {
        rememberPendingInvite(TOKEN);
        const { router } = open({}, signedInUser, '/verified');
        await heading('Alex Rivers invited you');
        expect(router.state.location.pathname).toBe('/invite');
    });

    it('makes friends with one tap, then is forgotten', async () => {
        rememberPendingInvite(TOKEN);
        const { calls } = open(
            { '/api/invites/accept': { body: { status: 'accepted' } } },
            signedInUser,
        );
        await click('Become friends');
        await heading('You and Alex Rivers are friends');
        expect(
            calls.find(({ path }) => path === '/api/invites/accept')?.body,
        ).toEqual({ token: TOKEN });
        expect(readPendingInvite()).toBeNull();
    });

    it('can be turned down', async () => {
        rememberPendingInvite(TOKEN);
        const { calls, router } = open({}, signedInUser);
        await click('Not now');
        await waitFor(() => expect(router.state.location.pathname).toBe('/'));
        expect(readPendingInvite()).toBeNull();
        expect(calls.map(({ path }) => path)).not.toContain(
            '/api/invites/accept',
        );
    });

    it('says so when it no longer works, or never did', async () => {
        rememberPendingInvite(TOKEN);
        open(
            { '/api/invites/look': refusal(404, 'invite_gone') },
            signedInUser,
        );
        await heading('This invite link doesn’t work');
        expect(readPendingInvite()).toBeNull();
    });

    it('isn’t for the person who made it', async () => {
        rememberPendingInvite(TOKEN);
        open({}, { ...signedInUser, id: inviter.id });
        await heading('This is your own invite link');
    });
});

describe('inviting someone', () => {
    it('makes a link and copies it', async () => {
        const { calls } = open(
            {
                '/api/invites': {
                    status: 201,
                    body: {
                        token: TOKEN,
                        expiresAt: '2027-01-10T12:00:00.000Z',
                    },
                },
            },
            signedInUser,
            '/friends',
        );
        await click('Make an invite link');
        const link =
            await screen.findByLabelText<HTMLInputElement>('Your invite link');
        expect(link.value).toBe(`${window.location.origin}/invite#${TOKEN}`);
        expect(screen.getByText(/until January 10, 2027/)).toBeTruthy();
        // Its own stand-in for the clipboard, which jsdom doesn't have.
        const person = userEvent.setup();
        await person.click(screen.getByRole('button', { name: 'Copy link' }));
        expect(await navigator.clipboard.readText()).toBe(link.value);
        expect(screen.getByText('Copied.')).toBeTruthy();
        expect(
            calls.filter(({ path }) => path === '/api/invites'),
        ).toHaveLength(1);
    });
});

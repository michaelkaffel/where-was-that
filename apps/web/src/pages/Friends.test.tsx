import { newId, type UserSummary } from '@wwt/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderAt, type Replies, signedInUser, stubApi } from '../test/harness';

// The friends page and the blocked list, against a stubbed API. Who may do
// what is tested in apps/api.

const alex: UserSummary = {
    id: newId(),
    username: 'alex_r',
    displayName: 'Alex Rivers',
    avatarKey: null,
};
const kit: UserSummary = {
    ...alex,
    id: newId(),
    username: 'kit',
    displayName: 'Kit',
};
const AT = '2026-12-26T12:00:00.000Z';
const NOTHING = { incoming: [], outgoing: [] };

const refusal = (status: number, code: string) => ({
    status,
    body: { error: { code, message: 'Refused' } },
});

const open = (replies: Replies = {}, path = '/friends') => {
    const calls = stubApi(replies, signedInUser);
    renderAt(path);
    return {
        changes: () =>
            calls
                .filter(({ method }) => method !== 'GET')
                .map(({ method, path: to }) => `${method} ${to}`),
        calls,
    };
};

const click = async (name: string) =>
    userEvent.click(await screen.findByRole('button', { name }));
const send = async (to: string) => {
    await userEvent.type(await screen.findByLabelText('Add a friend'), to);
    await click('Send request');
};

describe('sending a request', () => {
    it('says the same whoever it’s for, and lists what was typed', async () => {
        let sent = false;
        const { calls } = open({
            '/api/friends/requests': (_, method) => {
                if (method === 'POST') {
                    sent = true;
                    return { status: 201, body: { status: 'sent' } };
                }
                return {
                    body: {
                        incoming: [],
                        outgoing: sent
                            ? [{ id: newId(), to: 'sam_99', sentAt: AT }]
                            : [],
                    },
                };
            },
        });
        await send(' @Sam_99 ');
        expect(
            await screen.findByText(
                'Sent to sam_99. If they’re on Where Was That, they’ll see your request.',
            ),
        ).toBeTruthy();
        const list = screen.getByRole('region', { name: 'Sent requests' });
        expect(within(list).getByText('sam_99')).toBeTruthy();
        expect(calls.find(({ method }) => method === 'POST')?.body).toEqual({
            to: 'sam_99',
        });
        expect(
            screen.getByLabelText<HTMLInputElement>('Add a friend').value,
        ).toBe('');
    });

    it('says when it made friends at once', async () => {
        open({
            '/api/friends/requests': (_, method) =>
                method === 'POST'
                    ? { status: 201, body: { status: 'accepted' } }
                    : { body: NOTHING },
        });
        await send('alex_r');
        expect(await screen.findByText(/you’re friends now/)).toBeTruthy();
    });

    it('explains a refusal, and checks the name first', async () => {
        const { changes } = open({
            '/api/friends/requests': (_, method) =>
                method === 'POST'
                    ? refusal(429, 'friend_request_limit')
                    : { body: NOTHING },
        });
        await send('sam walker');
        expect(
            screen.getByText('Enter a username or an email address.'),
        ).toBeTruthy();
        expect(changes()).toEqual([]);
        await userEvent.clear(screen.getByLabelText('Add a friend'));
        await send('alex_r');
        expect(
            await screen.findByText(/You can send 20 requests a day/),
        ).toBeTruthy();
    });
});

describe('answering a request', () => {
    it('accepts, and the person moves to friends', async () => {
        let friends = false;
        const { changes } = open({
            '/api/friends/requests': () => ({
                body: {
                    incoming: friends ? [] : [{ user: alex, sentAt: AT }],
                    outgoing: [],
                },
            }),
            '/api/friends': () => ({
                body: {
                    friends: friends
                        ? [{ user: alex, friendsSince: AT, isWelcome: false }]
                        : [],
                },
            }),
            [`/api/friends/requests/${alex.id}/accept`]: () => {
                friends = true;
                return { status: 204 };
            },
        });
        await click('Accept Alex Rivers');
        const list = await screen.findByRole('button', {
            name: 'Unfriend Alex Rivers…',
        });
        expect(list).toBeTruthy();
        expect(
            screen.queryByRole('region', { name: 'Friend requests' }),
        ).toBeNull();
        expect(changes()).toEqual([
            `POST /api/friends/requests/${alex.id}/accept`,
        ]);
    });

    it('says so when it was cancelled meanwhile', async () => {
        open({
            '/api/friends/requests': {
                body: { incoming: [{ user: alex, sentAt: AT }], outgoing: [] },
            },
            [`/api/friends/requests/${alex.id}/decline`]: refusal(
                404,
                'not_found',
            ),
        });
        await click('Decline Alex Rivers');
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /no longer possible/,
        );
    });
});

describe('a friend', () => {
    const replies: Replies = {
        '/api/friends': {
            body: {
                friends: [
                    { user: alex, friendsSince: AT, isWelcome: false },
                    { user: kit, friendsSince: AT, isWelcome: false },
                ],
            },
        },
        [`/api/friends/${alex.id}`]: { status: 204 },
        [`/api/blocks/${kit.id}`]: { status: 204 },
    };

    it('is unfriended or blocked only after confirming', async () => {
        const { changes } = open(replies);
        await click('Unfriend Alex Rivers…');
        expect(screen.getByText(/^Unfriend Alex Rivers\?/)).toBeTruthy();
        await click('Cancel');
        expect(changes()).toEqual([]);
        await click('Unfriend Alex Rivers…');
        await click('Unfriend');
        await click('Block Kit…');
        await click('Block');
        expect(changes()).toEqual([
            `DELETE /api/friends/${alex.id}`,
            `POST /api/blocks/${kit.id}`,
        ]);
    });
});

describe('the friends page', () => {
    it('is the welcome friend, who can’t be added back', async () => {
        open({
            '/api/friends': {
                body: {
                    friends: [
                        { user: alex, friendsSince: AT, isWelcome: true },
                    ],
                },
            },
        });
        expect(await screen.findByText(/^Made Where Was That/)).toBeTruthy();
        await click('Unfriend Alex Rivers…');
        expect(
            screen.getByText(
                /^Unfriend Alex Rivers\?.*can’t add Alex Rivers back/,
            ),
        ).toBeTruthy();
    });

    it('offers a retry when it can’t load', async () => {
        let down = true;
        open({
            '/api/friends': () =>
                down
                    ? refusal(400, 'invalid_request')
                    : { body: { friends: [] } },
        });
        expect((await screen.findByRole('alert')).textContent).toBe(
            'Couldn’t load your friends.',
        );
        down = false;
        await click('Try again');
        expect(await screen.findByText(/^No friends yet/)).toBeTruthy();
    });

    it('is linked from home, with the requests waiting', async () => {
        open(
            {
                '/api/friends/requests': {
                    body: {
                        incoming: [{ user: alex, sentAt: AT }],
                        outgoing: [],
                    },
                },
            },
            '/',
        );
        await userEvent.click(
            await screen.findByRole('button', { name: /^Account menu/ }),
        );
        const link = await screen.findByRole('link', {
            name: 'Friends (1 request)',
        });
        expect(link.getAttribute('href')).toBe('/friends');
    });
});

describe('blocked people in settings', () => {
    it('can be unblocked', async () => {
        let blocked = [alex];
        const { changes } = open(
            {
                '/api/auth/list-accounts': { body: [] },
                '/api/blocks': () => ({ body: { blocked } }),
                [`/api/blocks/${alex.id}`]: () => {
                    blocked = [];
                    return { status: 204 };
                },
            },
            '/settings',
        );
        await click('Unblock Alex Rivers');
        expect(
            await screen.findByText('You haven’t blocked anyone.'),
        ).toBeTruthy();
        expect(changes()).toEqual([`DELETE /api/blocks/${alex.id}`]);
    });
});

import { newId, type Place, type UserSummary } from '@wwt/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
    defaultCategories,
    renderAt,
    type Replies,
    signedInUser,
    stubApi,
} from '../test/harness';

// The home page's panes, against a stubbed API. The feed has its own tests
// (ActivityPane.test.tsx), as does the map.

// jsdom has no WebGL.
vi.mock('../map/MapCanvas', () => ({ default: () => null }));

const place = (title: string): Place => ({
    id: newId(),
    ownerId: signedInUser.id,
    categoryId: defaultCategories[1]?.id ?? '',
    title,
    description: '',
    lat: 44.42,
    lng: -121.8,
    addressText: null,
    visitedOn: '2026-07-04',
    imageKey: null,
    isFavorite: false,
    isSample: false,
    copiedFromPlaceId: null,
    capturedAt: '2026-07-04T18:30:00.000Z',
    createdAt: '2026-07-04T18:30:00.000Z',
});

const person = (displayName: string): UserSummary => ({
    id: newId(),
    username: displayName.toLowerCase(),
    displayName,
    avatarKey: null,
});
const at = '2026-12-26T12:00:00.000Z';

const open = (replies: Replies = {}) => {
    const calls = stubApi(replies, signedInUser);
    renderAt('/');
    return calls;
};
const pane = (name: string) => screen.findByRole('region', { name });

describe('recently added places', () => {
    it('lists the latest 20 with their category', async () => {
        const places = Array.from({ length: 21 }, (_, index) =>
            place(`Place ${index + 1}`),
        );
        open({ '/api/places': { body: { places } } });
        const items = await within(await pane('Recently added')).findAllByRole(
            'listitem',
        );
        expect(items).toHaveLength(20);
        const first = within(items[0] as HTMLElement);
        expect(
            first.getByRole('link', { name: 'Place 1' }).getAttribute('href'),
        ).toBe(`/places/${places[0]?.id}`);
        expect(
            await first.findByText(defaultCategories[1]?.name ?? ''),
        ).toBeTruthy();
    });

    it('says when there are none', async () => {
        open();
        expect(
            await within(await pane('Recently added')).findByText(
                /^Nothing yet/,
            ),
        ).toBeTruthy();
    });
});

describe('the friends pane', () => {
    it('lists friends, and answers a request in place', async () => {
        const [alex, kit] = [person('Alex'), person('Kit')];
        let answered = false;
        const friend = (user: UserSummary) => ({
            user,
            friendsSince: at,
            isWelcome: false,
        });
        const calls = open({
            '/api/friends': () => ({
                body: {
                    friends: (answered ? [alex, kit] : [alex]).map(friend),
                },
            }),
            '/api/friends/requests': () => ({
                body: {
                    incoming: answered ? [] : [{ user: kit, sentAt: at }],
                    outgoing: [],
                },
            }),
            [`/api/friends/requests/${kit.id}/accept`]: () => {
                answered = true;
                return { status: 204 };
            },
        });
        const friends = within(await pane('Friends'));
        const list = await friends.findByRole('list', { name: 'Friends' });
        expect(within(list).getAllByRole('listitem')).toHaveLength(1);
        const loads = () =>
            calls.filter(({ path }) => path === '/api/activity').length;
        const before = loads();
        await userEvent.click(
            friends.getByRole('button', { name: 'Accept Kit' }),
        );
        expect(await within(list).findByText('Kit')).toBeTruthy();
        expect(
            friends.queryByRole('list', { name: 'Friend requests' }),
        ).toBeNull();
        // The feed beside it has the new friendship.
        expect(loads()).toBeGreaterThan(before);
    });

    it('counts requests still waiting for an answer', async () => {
        open({
            '/api/friends/requests': {
                body: {
                    incoming: [],
                    outgoing: ['kit', 'max'].map((to) => ({
                        id: newId(),
                        to,
                        sentAt: at,
                    })),
                },
            },
        });
        const friends = within(await pane('Friends'));
        expect(
            await friends.findByText(
                '2 requests you sent are waiting for an answer.',
            ),
        ).toBeTruthy();
        expect(friends.getByText(/^No friends yet/)).toBeTruthy();
    });

    it('offers a retry when it can’t load', async () => {
        let fails = true;
        open({
            '/api/friends': () =>
                fails
                    ? {
                          status: 400,
                          body: { error: { code: 'x', message: 'x' } },
                      }
                    : { body: { friends: [] } },
        });
        const friends = within(await pane('Friends'));
        await friends.findByText('Couldn’t load your friends.');
        fails = false;
        await userEvent.click(
            friends.getByRole('button', { name: 'Try again' }),
        );
        expect(await friends.findByText(/^No friends yet/)).toBeTruthy();
    });
});

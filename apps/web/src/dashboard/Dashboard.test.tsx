import {
    newId,
    type Place,
    type SharedPlace,
    type UserSummary,
} from '@wwt/shared';
import { cleanup, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
    defaultCategories,
    renderAt,
    type Replies,
    signedInUser,
    stubApi,
} from '../test/harness';

// The home page's panel, against a stubbed API. The feed has its own tests
// (ActivityTab.test.tsx), as does the map (PlacesMap.test.tsx).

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

const open = (replies: Replies = {}, path = '/') => {
    const calls = stubApi(replies, signedInUser);
    return { calls, router: renderAt(path) };
};
const panel = (name: string) => screen.findByRole('tabpanel', { name });
const openTab = async (name: string) =>
    userEvent.click(await screen.findByRole('tab', { name }));

/** As on a computer: the panel is beside the map. */
const beWide = () =>
    vi.spyOn(window, 'matchMedia').mockImplementation(
        (media) =>
            ({
                media,
                matches: true,
                addEventListener: () => undefined,
                removeEventListener: () => undefined,
            }) as unknown as MediaQueryList,
    );

const rows = async () =>
    within(
        await within(await panel('Places')).findByRole('list', {
            name: 'Places',
        }),
    ).getAllByRole('listitem');

describe('the tabs', () => {
    it('keep the open one in the address, and load only that one', async () => {
        const { calls, router } = open({}, '/?show=mine');
        const loads = () => calls.map(({ path }) => path);
        await panel('Places');
        expect(loads()).not.toContain('/api/activity');
        await openTab('Activity');
        expect(router.state.location.search).toBe('?show=mine&tab=activity');
        expect(await panel('Activity')).toBeTruthy();
        expect(screen.queryByRole('tabpanel', { name: 'Places' })).toBeNull();
        expect(loads()).toContain('/api/activity');
        await openTab('Places');
        expect(router.state.location.search).toBe('?show=mine');
    });

    it('open from the address, and ignore one that isn’t there', async () => {
        open({}, '/?tab=friends');
        expect(await panel('Friends')).toBeTruthy();
        cleanup();
        open({}, '/?tab=nope');
        expect(await panel('Places')).toBeTruthy();
    });
});

describe('the places', () => {
    const many = Array.from({ length: 21 }, (_, index) =>
        place(`Place ${index + 1}`),
    );

    it('lists the latest 20 with their category, and more when asked', async () => {
        open({ '/api/places': { body: { places: many } } });
        const items = await rows();
        expect(items).toHaveLength(20);
        const first = within(items[0] as HTMLElement);
        // On a phone, a row leads straight to its place.
        expect(
            first.getByRole('link', { name: 'Place 1' }).getAttribute('href'),
        ).toBe(`/places/${many[0]?.id}`);
        expect(first.getByText(defaultCategories[1]?.name ?? '')).toBeTruthy();
        await userEvent.click(
            screen.getByRole('button', { name: 'Show more' }),
        );
        expect(await rows()).toHaveLength(21);
        expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
    });

    it('lists friends’ after the user’s own, as the filters say', async () => {
        const friends: SharedPlace = {
            id: newId(),
            owner: person('Alex'),
            categoryName: 'Overlooks',
            title: 'Dog Mountain',
            description: '',
            lat: 45.7,
            lng: -121.7,
            visitedOn: '2026-07-04',
            imageKey: null,
            isFavorite: true,
            notes: null,
            sharedAt: at,
        };
        open({
            '/api/places': { body: { places: [place('Suttle Lake')] } },
            '/api/shared': { body: { places: [friends] } },
        });
        const titles = async () =>
            (await rows()).map(
                (row) => within(row).getByRole('link').textContent,
            );
        expect(await titles()).toEqual(['Suttle Lake', 'Dog Mountain']);
        expect(screen.getByText('Overlooks, shared by Alex')).toBeTruthy();
        expect(
            screen
                .getByRole('link', { name: 'Dog Mountain' })
                .getAttribute('href'),
        ).toBe(`/shared/${friends.id}`);
        await userEvent.click(screen.getByRole('button', { name: 'Shared' }));
        expect(await titles()).toEqual(['Dog Mountain']);
    });

    it('are turned on and off by category, or all at once', async () => {
        const [campsites, hikes] = defaultCategories.map(({ id }) => id);
        const camp = { ...place('Jumbo Rocks'), categoryId: campsites ?? '' };
        const hike = place('Old Rag');
        const from = (title: string, categoryName: string): SharedPlace => ({
            id: newId(),
            owner: person('Alex'),
            categoryName,
            title,
            description: '',
            lat: 45.7,
            lng: -121.7,
            visitedOn: '2026-07-04',
            imageKey: null,
            isFavorite: false,
            notes: null,
            sharedAt: at,
        });
        const { router } = open({
            '/api/places': { body: { places: [camp, hike] } },
            '/api/shared': {
                body: {
                    places: [
                        from('Dog Mountain', 'hikes'),
                        from('Bagby', 'Hot springs'),
                    ],
                },
            },
        });
        const titles = async () =>
            (await rows()).map(
                (row) => within(row).getByRole('link').textContent,
            );
        const click = (name: string) =>
            userEvent.click(screen.getByRole('button', { name }));
        const pressed = (name: string) =>
            screen.getByRole('button', { name }).getAttribute('aria-pressed');
        const addLink = () =>
            screen
                .getByRole('link', { name: 'Add a place' })
                .getAttribute('href');
        const all = ['Jumbo Rocks', 'Old Rag', 'Dog Mountain', 'Bagby'];
        expect(await titles()).toEqual(all);
        expect(pressed('All categories')).toBe('true');

        // A friend's place goes with the category of the same name.
        await click('Hikes');
        expect(await titles()).toEqual(['Jumbo Rocks']);
        expect(router.state.location.search).toBe(
            `?off=${encodeURIComponent(hikes ?? '')}`,
        );
        expect(pressed('Hikes')).toBe('false');
        expect(pressed('All categories')).toBe('mixed');
        await click('All categories');
        expect(await titles()).toEqual(all);
        expect(router.state.location.search).toBe('');

        await click('All categories');
        expect(screen.queryByRole('list', { name: 'Places' })).toBeNull();
        expect(screen.getByText(/^Every category is off/)).toBeTruthy();
        expect(addLink()).toBe('/places/new');
        await click('Hikes');
        expect(await titles()).toEqual(['Old Rag', 'Dog Mountain']);
        // The only one on is where a new place most likely goes.
        expect(addLink()).toBe(`/places/new?category=${hikes}`);
    });

    it('ignores a category in the address that’s gone', async () => {
        open(
            { '/api/places': { body: { places: [place('Old Rag')] } } },
            `/?off=${newId()}`,
        );
        expect(await rows()).toHaveLength(1);
        expect(
            screen
                .getByRole('button', { name: 'All categories' })
                .getAttribute('aria-pressed'),
        ).toBe('true');
    });

    it('beside the map, shows a place there, and Escape goes back', async () => {
        beWide();
        const [lake, rock] = [place('Suttle Lake'), place('Smith Rock')];
        const { router } = open(
            { '/api/places': { body: { places: [lake, rock] } } },
            '/?show=mine',
        );
        await rows();
        const row = screen.getByRole('link', { name: 'Smith Rock' });
        await userEvent.click(row);
        expect(router.state.location.search).toBe(
            `?show=mine&place=${rock.id}`,
        );
        expect(row.getAttribute('aria-current')).toBe('true');
        const card = within(screen.getByRole('region', { name: 'Smith Rock' }));
        const link = card.getByRole('link', { name: 'View place' });
        expect(link.getAttribute('href')).toBe(`/places/${rock.id}`);
        expect(document.activeElement).toBe(link);

        await userEvent.keyboard('{Escape}');
        expect(screen.queryByRole('region', { name: 'Smith Rock' })).toBeNull();
        expect(document.activeElement).toBe(row);
        expect(router.state.location.search).toBe('?show=mine');
    });

    it('opens with the address’s place, however far down it is', async () => {
        beWide();
        const last = many[20];
        open(
            { '/api/places': { body: { places: many } } },
            `/?place=${last?.id}`,
        );
        expect(
            await screen.findByRole('region', { name: 'Place 21' }),
        ).toBeTruthy();
        expect(await rows()).toHaveLength(21);
        // Nobody picked it just now, so the focus stays put.
        expect(document.activeElement).toBe(document.body);
    });

    it('says when there are none', async () => {
        open();
        expect(
            await within(await panel('Places')).findByText(/^Nothing yet/),
        ).toBeTruthy();
    });
});

describe('the friends tab', () => {
    it('lists friends, and answers a request in place', async () => {
        const [alex, kit] = [person('Alex'), person('Kit')];
        let answered = false;
        const friend = (user: UserSummary) => ({
            user,
            friendsSince: at,
            isWelcome: false,
        });
        const { calls } = open(
            {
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
            },
            '/?tab=friends',
        );
        const friends = within(await panel('Friends'));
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
        // The feed has the new friendship when it's looked at next.
        await openTab('Activity');
        await panel('Activity');
        expect(loads()).toBeGreaterThan(before);
    });

    it('counts requests still waiting for an answer', async () => {
        open(
            {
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
            },
            '/?tab=friends',
        );
        const friends = within(await panel('Friends'));
        expect(
            await friends.findByText(
                '2 requests you sent are waiting for an answer.',
            ),
        ).toBeTruthy();
        expect(friends.getByText(/^No friends yet/)).toBeTruthy();
    });

    it('offers a retry when it can’t load', async () => {
        let fails = true;
        open(
            {
                '/api/friends': () =>
                    fails
                        ? {
                              status: 400,
                              body: { error: { code: 'x', message: 'x' } },
                          }
                        : { body: { friends: [] } },
            },
            '/?tab=friends',
        );
        const friends = within(await panel('Friends'));
        await friends.findByText('Couldn’t load your friends.');
        fails = false;
        await userEvent.click(
            friends.getByRole('button', { name: 'Try again' }),
        );
        expect(await friends.findByText(/^No friends yet/)).toBeTruthy();
    });
});

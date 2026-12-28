import {
    type Category,
    type Friend,
    newId,
    type Place,
    type PlaceShare,
    type SetPlaceShares,
    type SharedPlace,
    type UserSummary,
} from '@wwt/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { MapProps } from '../map/MapCanvas';
import {
    defaultCategories,
    renderAt,
    type Replies,
    signedInUser,
    stubApi,
} from '../test/harness';

// Sharing a place, and the places friends share, against a stubbed API.

// A stand-in for the map's canvas: jsdom has no WebGL.
vi.mock('../map/MapCanvas', () => ({
    default: ({ label, pins }: MapProps) => (
        <div role="region" aria-label={label}>
            {pins.map((pin) => (
                <span key={pin.id}>{pin.label}</span>
            ))}
        </div>
    ),
}));

const person = (displayName: string): UserSummary => ({
    id: newId(),
    username: displayName.toLowerCase(),
    displayName,
    avatarKey: null,
});
const alex = person('Alex');
const kit = person('Kit');
const AT = '2026-12-26T12:00:00.000Z';
const friends: Friend[] = [alex, kit].map((user) => ({
    user,
    friendsSince: AT,
    isWelcome: false,
}));

const [campsites] = defaultCategories as [Category];
const lake: Place = {
    id: newId(),
    ownerId: signedInUser.id,
    categoryId: campsites.id,
    title: 'Suttle Lake',
    description: '',
    lat: 44.42,
    lng: -121.8,
    addressText: null,
    visitedOn: '2026-07-04',
    imageKey: null,
    isFavorite: false,
    isSample: false,
    copiedFromPlaceId: null,
    capturedAt: AT,
    createdAt: AT,
};

const shareOf = (user: UserSummary, includeNotes: boolean): PlaceShare => ({
    user,
    includeNotes,
    sharedAt: AT,
});

const sharedPlace = (
    title: string,
    owner: UserSummary,
    more: Partial<SharedPlace> = {},
): SharedPlace => ({
    id: newId(),
    owner,
    categoryName: 'Overlooks',
    title,
    description: 'Go at sunset.',
    lat: 44.42,
    lng: -121.8,
    visitedOn: '2026-07-04',
    imageKey: null,
    isFavorite: false,
    notes: null,
    sharedAt: AT,
    ...more,
});

const open = (path: string, replies: Replies = {}) => {
    const calls = stubApi(
        {
            '/api/friends': { body: { friends } },
            '/api/places': { body: { places: [lake] } },
            [`/api/places/${lake.id}/notes`]: { body: { notes: [] } },
            ...replies,
        },
        signedInUser,
    );
    const router = renderAt(path);
    return { calls, router };
};
const click = async (name: string) =>
    userEvent.click(await screen.findByRole('button', { name }));

describe('sharing a place', () => {
    const PATH = `/places/${lake.id}`;
    const SHARES = `/api${PATH}/shares`;
    const section = () => screen.findByRole('region', { name: 'Sharing' });

    it('sends the ticked friends, with notes only where chosen', async () => {
        let shares: PlaceShare[] = [];
        const { calls } = open(PATH, {
            [SHARES]: (body, method) => {
                if (method === 'PUT') {
                    const sent = (body as SetPlaceShares).shares;
                    shares = friends.flatMap(({ user }) => {
                        const share = sent.find(
                            ({ userId }) => userId === user.id,
                        );
                        return share === undefined
                            ? []
                            : [shareOf(user, share.includeNotes)];
                    });
                }
                return { body: { shares } };
            },
        });
        const sharing = await section();
        expect(
            await within(sharing).findByText('Only you can see this place.'),
        ).toBeTruthy();
        await click('Share…');
        // No notes to choose until someone is ticked.
        expect(screen.queryByLabelText(/^Include my notes/)).toBeNull();
        await userEvent.click(screen.getByRole('checkbox', { name: /^Alex/ }));
        await userEvent.click(screen.getByRole('checkbox', { name: /^Kit/ }));
        await userEvent.click(
            screen.getByLabelText('Include my notes for Kit'),
        );
        await click('Save sharing');
        expect(
            await screen.findByText('Shared with Alex and Kit (with notes).'),
        ).toBeTruthy();
        expect(calls.filter(({ method }) => method === 'PUT')).toMatchObject([
            {
                path: SHARES,
                body: {
                    shares: [
                        { userId: alex.id, includeNotes: false },
                        { userId: kit.id, includeNotes: true },
                    ],
                },
            },
        ]);
    });

    it('starts from who can see it, and can stop sharing', async () => {
        let shares = [shareOf(kit, true)];
        const { calls } = open(PATH, {
            [SHARES]: (_body, method) => {
                if (method === 'PUT') shares = [];
                return { body: { shares } };
            },
        });
        await click('Change sharing…');
        const box = screen.getByRole<HTMLInputElement>('checkbox', {
            name: /^Kit/,
        });
        expect(box.checked).toBe(true);
        await userEvent.click(box);
        await click('Save sharing');
        expect(
            await screen.findByText('Only you can see this place.'),
        ).toBeTruthy();
        expect(calls.find(({ method }) => method === 'PUT')?.body).toEqual({
            shares: [],
        });
    });

    it('says why when a friend is gone, and drops them from the list', async () => {
        let listed = friends;
        open(PATH, {
            '/api/friends': () => ({ body: { friends: listed } }),
            [SHARES]: (_body, method) => {
                if (method !== 'PUT') return { body: { shares: [] } };
                listed = friends.slice(1);
                return {
                    status: 409,
                    body: { error: { code: 'not_friends', message: '' } },
                };
            },
        });
        await click('Share…');
        await userEvent.click(screen.getByRole('checkbox', { name: /^Alex/ }));
        await click('Save sharing');
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /no longer your friend/,
        );
        await waitFor(() =>
            expect(
                screen.queryByRole('checkbox', { name: /^Alex/ }),
            ).toBeNull(),
        );
        expect(screen.getByRole('checkbox', { name: /^Kit/ })).toBeTruthy();
    });

    it('leaves out the welcome friend, who’d never see it', async () => {
        open(PATH, {
            '/api/friends': {
                body: {
                    friends: [
                        { user: alex, friendsSince: AT, isWelcome: true },
                    ],
                },
            },
            [SHARES]: { body: { shares: [] } },
        });
        const sharing = await section();
        expect(
            await within(sharing).findByRole('link', { name: 'Add a friend' }),
        ).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Share…' })).toBeNull();
    });

    it('points to the friends page without any', async () => {
        open(PATH, { '/api/friends': { body: { friends: [] } } });
        expect(
            within(await section()).queryByRole('button', { name: 'Share…' }),
        ).toBeNull();
        expect(
            (
                await screen.findByRole('link', { name: 'Add a friend' })
            ).getAttribute('href'),
        ).toBe('/friends');
    });
});

describe('shared with me', () => {
    const point = sharedPlace('Dog Mountain', alex, { isFavorite: true });
    const cove = sharedPlace('Short Sand', kit);
    const both = { '/api/shared': { body: { places: [point, cove] } } };
    const titles = async () =>
        within(
            await screen.findByRole('list', {
                name: 'Places shared with you',
            }),
        )
            .getAllByRole('link')
            .map((link) => link.textContent);

    const pins = async () =>
        [
            ...(
                await screen.findByRole('region', {
                    name: 'Map of places shared with you',
                })
            ).children,
        ].map((pin) => pin.textContent);
    const DOG = 'Dog Mountain (Overlooks, shared by Alex)';
    const SAND = 'Short Sand (Overlooks, shared by Kit)';

    it('switches each friend on and off, on the map and in the list', async () => {
        const { router } = open('/shared', both);
        expect(await titles()).toEqual(['Dog Mountain', 'Short Sand']);
        expect(await pins()).toEqual([DOG, SAND]);
        expect(screen.getByText('Overlooks, from Alex')).toBeTruthy();

        await click('Alex');
        expect(await titles()).toEqual(['Short Sand']);
        expect(await pins()).toEqual([SAND]);
        expect(router.state.location.search).toBe(`?friend=${kit.id}`);

        await click('Kit');
        expect(await pins()).toEqual([]);
        expect(screen.getByText(/^Choose a friend/)).toBeTruthy();

        await click('Alex');
        expect(await titles()).toEqual(['Dog Mountain']);
        await click('Show everyone');
        expect(await pins()).toEqual([DOG, SAND]);
        expect(router.state.location.search).toBe('');
        expect(
            screen.queryByRole('button', { name: 'Show everyone' }),
        ).toBeNull();
    });

    it('shows everyone’s for a friend who has stopped sharing', async () => {
        open(`/shared?friend=${newId()}`, both);
        expect(await titles()).toHaveLength(2);
    });

    it('has no switches for a single friend', async () => {
        open('/shared', { '/api/shared': { body: { places: [cove] } } });
        expect(await pins()).toEqual([SAND]);
        expect(screen.queryByRole('group')).toBeNull();
    });

    it('opens from the friends page on one friend’s places', async () => {
        open('/friends', both);
        const links = await screen.findAllByRole('link', {
            name: '1 place shared with you',
        });
        await userEvent.click(links[1] as HTMLElement);
        expect(await titles()).toEqual(['Short Sand']);
    });

    it('says so when there are none', async () => {
        open('/shared');
        expect(await screen.findByText(/^Nothing yet/)).toBeTruthy();
    });

    it('shows a place to look at and star, never to change', async () => {
        const place = sharedPlace('Dog Mountain', alex, {
            imageKey: 'photos/alex/1',
            notes: [
                {
                    id: newId(),
                    placeId: newId(),
                    authorId: alex.id,
                    body: 'Start early.',
                    capturedAt: AT,
                    createdAt: AT,
                },
            ],
        });
        let isFavorite = false;
        const { calls } = open(`/shared/${place.id}`, {
            '/api/shared': () => ({
                body: { places: [{ ...place, isFavorite }] },
            }),
            [`/api/shared/${place.id}/favorite`]: (body) => {
                ({ isFavorite } = body as { isFavorite: boolean });
                return { status: 204 };
            },
        });
        expect(
            (await screen.findByAltText('Photo of Dog Mountain')).getAttribute(
                'src',
            ),
        ).toBe(`/api/shared/${place.id}/photo/display?v=photos%2Falex%2F1`);
        const notes = screen.getByRole('region', { name: 'Notes from Alex' });
        expect(within(notes).getByText('Start early.')).toBeTruthy();
        await screen.findByRole('button', { name: 'Save a copy…' });
        expect(
            within(screen.getByRole('main'))
                .getAllByRole('button')
                .map((each) => each.textContent),
        ).toEqual([
            '☆Favorite',
            'Save a copy…',
            'Remove from Shared with me…',
            // The photo itself, and the map in its corner.
            '',
            'Map',
        ]);
        expect(screen.queryByRole('textbox')).toBeNull();
        await click('Favorite');
        await waitFor(() =>
            expect(
                screen
                    .getByRole('button', { name: 'Favorite' })
                    .getAttribute('aria-pressed'),
            ).toBe('true'),
        );
        expect(calls.filter(({ method }) => method === 'PUT')).toHaveLength(1);
    });

    it('saves a copy in the matching category, then leads to it', async () => {
        const overlooks = defaultCategories.find(
            ({ name }) => name === 'Overlooks',
        );
        const refused = {
            status: 403,
            body: { error: { code: 'plan_limit', message: '' } },
        };
        let full = true;
        const { calls } = open(`/shared/${point.id}`, {
            ...both,
            [`/api/shared/${point.id}/copy`]: (body) =>
                full
                    ? refused
                    : {
                          status: 201,
                          body: {
                              ...lake,
                              ...(body as object),
                              copiedFromPlaceId: point.id,
                          },
                      },
        });
        await click('Save a copy…');
        expect(
            screen.getByLabelText<HTMLSelectElement>('Save it in').value,
        ).toBe(overlooks?.id);
        await click('Save copy');
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /^The free plan includes 50 places/,
        );
        full = false;
        await click('Save copy');
        const link = await screen.findByRole('link', {
            name: 'View your copy',
        });
        const sent = calls.filter(({ method }) => method === 'POST');
        // The retry is the same copy.
        expect(sent[1]?.body).toEqual(sent[0]?.body);
        const { id } = sent[0]?.body as { id: string };
        expect(link.getAttribute('href')).toBe(`/places/${id}`);
        expect(
            screen.queryByRole('button', { name: 'Save a copy…' }),
        ).toBeNull();
    });

    it('can remove the original while saving, and opens the copy', async () => {
        let listed = [point, cove];
        const { calls, router } = open(`/shared/${point.id}`, {
            '/api/shared': () => ({ body: { places: listed } }),
            [`/api/shared/${point.id}/copy`]: (body) => {
                listed = [cove];
                const { id } = body as { id: string };
                return { status: 201, body: { ...lake, id, title: 'Mine' } };
            },
        });
        await click('Save a copy…');
        // Not included with this one, so there are none to lose.
        expect(
            screen.getByText('You’ll no longer see Alex’s updates.'),
        ).toBeTruthy();
        await userEvent.click(
            screen.getByRole('checkbox', { name: /^Also remove it/ }),
        );
        await click('Save copy');
        expect(
            await screen.findByRole('heading', { level: 1, name: 'Mine' }),
        ).toBeTruthy();
        const body = calls.find(({ method }) => method === 'POST')?.body;
        expect(body).toMatchObject({ removeShared: true });
        await router.navigate('/shared');
        expect(await titles()).toEqual(['Short Sand']);
    });

    it('can be removed, after confirming', async () => {
        let listed = [point, cove];
        const { calls } = open(`/shared/${point.id}`, {
            '/api/shared': () => ({ body: { places: listed } }),
            [`/api/shared/${point.id}`]: () => {
                listed = [cove];
                return { status: 204 };
            },
        });
        await click('Remove from Shared with me…');
        expect(calls.some(({ method }) => method === 'DELETE')).toBe(false);
        await click('Remove');
        await waitFor(async () =>
            expect(await titles()).toEqual(['Short Sand']),
        );
    });

    it('hides the notes section unless they’re included', async () => {
        open(`/shared/${point.id}`, both);
        expect(
            await screen.findByRole('heading', { name: 'Dog Mountain' }),
        ).toBeTruthy();
        expect(screen.queryByRole('region', { name: /^Notes/ })).toBeNull();
    });

    it('explains a place that’s no longer shared', async () => {
        open(`/shared/${newId()}`, both);
        expect(
            await screen.findByRole('heading', { name: 'Place not available' }),
        ).toBeTruthy();
    });
});

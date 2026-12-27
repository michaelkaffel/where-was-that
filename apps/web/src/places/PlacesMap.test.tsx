import { newId, type Place, type SharedPlace } from '@wwt/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapProps } from '../map/MapCanvas';
import {
    defaultCategories,
    renderAt,
    signedInUser,
    stubApi,
} from '../test/harness';

// The home page's map, with a stand-in for the canvas: jsdom has no WebGL.
// The real one is tested in e2e/map.spec.ts.

const canvas = vi.hoisted(() => ({ fails: false }));
vi.mock('../map/MapCanvas', async () => {
    const { useEffect } = await import('react');
    const MapCanvas = ({
        label,
        pins,
        onFail,
    }: MapProps & { onFail: () => void }) => {
        useEffect(() => {
            if (canvas.fails) onFail();
        }, [onFail]);
        return (
            <div role="region" aria-label={label}>
                {pins.map((pin) => (
                    <span key={pin.id}>
                        {pin.label} at {pin.lat}, {pin.lng}
                        {pin.color && ` in ${pin.color}`}
                    </span>
                ))}
            </div>
        );
    };
    return { default: MapCanvas };
});

const place: Place = {
    id: newId(),
    ownerId: signedInUser.id,
    categoryId: newId(),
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
    capturedAt: '2026-07-04T18:30:00.000Z',
    createdAt: '2026-07-04T18:30:00.000Z',
};

const friends: SharedPlace = {
    id: newId(),
    owner: {
        id: newId(),
        username: 'alex',
        displayName: 'Alex',
        avatarKey: null,
    },
    categoryName: 'Overlooks',
    title: 'Dog Mountain',
    description: '',
    lat: 45.7,
    lng: -121.7,
    visitedOn: '2026-07-04',
    imageKey: null,
    isFavorite: true,
    notes: null,
    sharedAt: '2026-12-26T12:00:00.000Z',
};
const FRIENDS = /^Dog Mountain \(Overlooks, shared by Alex\) at/;

beforeEach(() => {
    canvas.fails = false;
});

describe('the map of places', () => {
    it('colors and names each pin by its category', async () => {
        const hikes = defaultCategories[1];
        stubApi(
            {
                '/api/places': {
                    body: { places: [{ ...place, categoryId: hikes?.id }] },
                },
            },
            signedInUser,
        );
        renderAt('/');
        expect(
            await screen.findByText(
                'Suttle Lake (Hikes) at 44.42, -121.8 in var(--category-green)',
            ),
        ).toBeTruthy();
    });

    it('still shows the pins when the categories can’t be loaded', async () => {
        stubApi(
            {
                '/api/places': { body: { places: [place] } },
                '/api/categories': {
                    status: 400,
                    body: { error: { code: 'invalid_request', message: '' } },
                },
            },
            signedInUser,
        );
        renderAt('/');
        expect(await screen.findByText(/^Suttle Lake at/)).toBeTruthy();
    });

    it('pins each place', async () => {
        stubApi({ '/api/places': { body: { places: [place] } } }, signedInUser);
        renderAt('/');
        expect(
            await screen.findByRole('region', { name: 'Map of your places' }),
        ).toBeTruthy();
        expect(screen.getByText('Suttle Lake at 44.42, -121.8')).toBeTruthy();
    });

    it('shows only the favorites when asked, and all again', async () => {
        const starred = {
            ...place,
            id: newId(),
            title: 'Smith Rock',
            isFavorite: true,
        };
        stubApi(
            { '/api/places': { body: { places: [place, starred] } } },
            signedInUser,
        );
        const router = renderAt('/');
        await screen.findByText(/^Suttle Lake at/);
        const filter = screen.getByRole('button', { name: 'Favorites only' });
        expect(filter.getAttribute('aria-pressed')).toBe('false');
        await userEvent.click(filter);
        expect(screen.queryByText(/^Suttle Lake at/)).toBeNull();
        expect(screen.getByText(/^Smith Rock at/)).toBeTruthy();
        expect(filter.getAttribute('aria-pressed')).toBe('true');
        expect(router.state.location.search).toBe('?favorites=1');
        await userEvent.click(filter);
        expect(screen.getByText(/^Suttle Lake at/)).toBeTruthy();
        expect(router.state.location.search).toBe('');
    });

    it('shows friends’ places too, and either alone', async () => {
        stubApi(
            {
                '/api/places': { body: { places: [place] } },
                '/api/shared': { body: { places: [friends] } },
            },
            signedInUser,
        );
        const router = renderAt('/');
        // The activity feed below has an All and a Mine of its own.
        const click = (name: string) =>
            userEvent.click(
                (name === 'Favorites only'
                    ? screen
                    : within(
                          screen.getByRole('group', { name: 'Whose places' }),
                      )
                ).getByRole('button', { name }),
            );
        const shown = () => [
            screen.queryByText(/^Suttle Lake at/) !== null,
            screen.queryByText(FRIENDS) !== null,
        ];
        await screen.findByText(FRIENDS);
        expect(shown()).toEqual([true, true]);
        await click('Mine');
        expect(shown()).toEqual([true, false]);
        // The filters combine: none of the user's own is a favorite.
        await click('Favorites only');
        expect(shown()).toEqual([false, false]);
        expect(screen.getByText(/^No favorites here yet/)).toBeTruthy();
        await click('Shared with me');
        expect(shown()).toEqual([false, true]);
        expect(router.state.location.search).toBe('?show=shared&favorites=1');
        await click('Favorites only');
        await click('All');
        expect(shown()).toEqual([true, true]);
        expect(router.state.location.search).toBe('');
    });

    it('shows a saved copy in place of the original', async () => {
        const copy = {
            ...place,
            title: 'My Dog Mountain',
            copiedFromPlaceId: friends.id,
        };
        stubApi(
            {
                '/api/places': { body: { places: [copy] } },
                '/api/shared': { body: { places: [friends] } },
            },
            signedInUser,
        );
        renderAt('/');
        await screen.findByText(/^My Dog Mountain at/);
        expect(screen.queryByText(FRIENDS)).toBeNull();
        // The original is the starred one, and still there to find.
        await userEvent.click(
            screen.getByRole('button', { name: 'Favorites only' }),
        );
        expect(screen.getByText(FRIENDS)).toBeTruthy();
    });

    it('offers no choice when nothing is shared', async () => {
        stubApi({ '/api/places': { body: { places: [place] } } }, signedInUser);
        renderAt('/?show=shared');
        expect(await screen.findByText(/^Suttle Lake at/)).toBeTruthy();
        expect(
            screen.queryByRole('group', { name: 'Whose places' }),
        ).toBeNull();
    });

    it('still shows the user’s own when friends’ can’t be loaded', async () => {
        stubApi(
            {
                '/api/places': { body: { places: [place] } },
                '/api/shared': {
                    status: 400,
                    body: { error: { code: 'invalid_request', message: '' } },
                },
            },
            signedInUser,
        );
        renderAt('/');
        expect(await screen.findByText(/^Suttle Lake at/)).toBeTruthy();
        expect(screen.getByRole('alert').textContent).toBe(
            'Couldn’t load the places shared with you.',
        );
    });

    it('has no filter before the first place', async () => {
        stubApi({}, signedInUser);
        renderAt('/');
        await screen.findByRole('region', { name: 'Map of your places' });
        expect(
            screen.queryByRole('button', { name: 'Favorites only' }),
        ).toBeNull();
    });

    it('says what the map covers and how to ask for more', async () => {
        stubApi({}, signedInUser);
        renderAt('/');
        expect(
            await screen.findByText(/covers North and Central America/),
        ).toBeTruthy();
        expect(
            screen
                .getByRole('link', { name: 'contact@where-was-that.com' })
                .getAttribute('href'),
        ).toBe('mailto:contact@where-was-that.com');
    });

    it("isn't loaded for a signed-out visitor", async () => {
        const calls = stubApi();
        renderAt('/');
        await screen.findByRole('link', { name: 'Sign in' });
        expect(calls.map((call) => call.path)).not.toContain('/api/places');
    });

    it('says so when the device can’t draw it', async () => {
        canvas.fails = true;
        stubApi({}, signedInUser);
        renderAt('/');
        expect(
            await screen.findByText('The map can’t be shown on this device.'),
        ).toBeTruthy();
    });

    it("offers a retry when the places can't be loaded", async () => {
        let down = true;
        stubApi(
            {
                '/api/places': () =>
                    down
                        ? {
                              status: 400,
                              body: {
                                  error: {
                                      code: 'invalid_request',
                                      message: '',
                                  },
                              },
                          }
                        : { body: { places: [place] } },
            },
            signedInUser,
        );
        renderAt('/');
        expect((await screen.findByRole('alert')).textContent).toBe(
            'Couldn’t load your places.',
        );
        down = false;
        await userEvent.click(
            screen.getByRole('button', { name: 'Try again' }),
        );
        expect(await screen.findByText(/^Suttle Lake at/)).toBeTruthy();
    });
});

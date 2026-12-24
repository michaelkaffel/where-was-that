import { type Category, newId, type Place } from '@wwt/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapProps } from '../map/MapCanvas';
import {
    defaultCategories,
    renderAt,
    type Replies,
    signedInUser,
    stubApi,
} from '../test/harness';

// The place form, against a stubbed API and a stand-in for the map's canvas:
// jsdom has no WebGL. The real map is tapped in e2e/places.spec.ts.

vi.mock('../map/MapCanvas', () => {
    const MapCanvas = ({ label, pins, onPick }: MapProps) => (
        <div role="region" aria-label={label}>
            {pins.map((pin) => (
                <span key={pin.id}>
                    {pin.label} at {pin.lat}, {pin.lng}
                </span>
            ))}
            {onPick !== undefined && (
                <button
                    type="button"
                    onClick={() => onPick({ lat: 44.42, lng: -121.8 })}
                >
                    Tap the map
                </button>
            )}
        </div>
    );
    return { default: MapCanvas };
});

/** Stands in for the canvas, which jsdom lacks; e2e/photos.spec.ts has it. */
vi.mock('../photos/compress', () => ({
    compressPhoto: (file: File) =>
        file.type === 'image/jpeg'
            ? Promise.resolve({
                  display: new Blob(['large']),
                  thumbnail: new Blob(['small']),
              })
            : Promise.reject(new Error('Unreadable')),
}));

const [campsites, hikes] = defaultCategories as [Category, Category];

const refusal = (status: number, code: string) => ({
    status,
    body: { error: { code, message: 'Refused' } },
});

/** The place the API would save from a request's body. */
const savedFrom = (body: unknown): Place => ({
    ...(body as Place),
    ownerId: signedInUser.id,
    imageKey: null,
    isFavorite: false,
    isSample: false,
    copiedFromPlaceId: null,
    createdAt: '2026-12-23T12:00:00.000Z',
});

const open = (replies: Replies = {}, path = '/places/new') => {
    const calls = stubApi(
        // The same object, so a test can add a reply later.
        Object.assign(replies, {
            '/api/places': (body: unknown, method: string) =>
                method === 'POST'
                    ? { status: 201, body: savedFrom(body) }
                    : { body: { places: [] } },
            ...replies,
        }),
        signedInUser,
    );
    const posts = () =>
        calls.filter(
            (call) => call.path === '/api/places' && call.method === 'POST',
        );
    return { calls, posts, router: renderAt(path) };
};

const fromHikes = `/places/new?category=${hikes.id}`;

const field = (name: string) => screen.findByLabelText<HTMLInputElement>(name);
const click = async (name: string) =>
    userEvent.click(await screen.findByRole('button', { name }));
const save = () => click('Save place');

/** Everything the form needs, opened from Hikes. */
const fillIn = async () => {
    await userEvent.type(await field('Title'), 'Tam McArthur Rim');
    await click('Tap the map');
};

const stubLocation = (
    getCurrentPosition: (
        found: (position: unknown) => void,
        failed: (error: unknown) => void,
    ) => void,
) => vi.stubGlobal('navigator', { geolocation: { getCurrentPosition } });

beforeEach(() => {
    vi.unstubAllGlobals();
});

describe('the photo', () => {
    const choose = async (type = 'image/jpeg') =>
        userEvent
            .setup({ applyAccept: false })
            .upload(
                await field('Photo file'),
                new File(['x'], 'photo', { type }),
            );
    /** From the category page, so the places are already loaded. */
    const openForm = async (replies: Replies = {}) => {
        const opened = open(replies, `/categories/${hikes.id}`);
        await screen.findByText('No places here yet.');
        await userEvent.click(
            screen.getByRole('link', { name: 'Add a place' }),
        );
        return opened;
    };
    const preview = () => screen.queryByAltText('The photo for this place');

    beforeEach(() => {
        // jsdom has neither.
        URL.createObjectURL = () => 'blob:photo';
        URL.revokeObjectURL = () => undefined;
    });

    it('uploads after the place, and says when only the photo fails', async () => {
        // No answer for the photo at first, as if the signal dropped.
        const replies: Replies = {};
        const { calls, posts, router } = await openForm(replies);
        await fillIn();
        await choose();
        await waitFor(() => expect(preview()).toBeTruthy());
        await save();
        expect(
            await screen.findByText(/^The place is saved, but not the change/),
        ).toBeTruthy();
        expect(router.state.location.pathname).toBe('/places/new');

        const place = savedFrom(posts()[0]?.body);
        const path = `/api/places/${place.id}/photo`;
        replies[path] = { body: { ...place, imageKey: 'photos/me/1' } };
        await save();
        const list = await screen.findByRole('list', { name: 'Places' });
        expect(list.querySelector('img')?.getAttribute('src')).toBe(
            `${path}/thumbnail?v=photos%2Fme%2F1`,
        );
        // The retry kept the place's id.
        expect(savedFrom(posts()[1]?.body).id).toBe(place.id);
        expect(calls.filter((call) => call.path === path)).toHaveLength(2);
    });

    it('can be taken off before saving, and refuses other files', async () => {
        const { calls } = await openForm();
        await fillIn();
        await choose('application/pdf');
        expect(
            await screen.findByText(/^That file couldn’t be read/),
        ).toBeTruthy();
        expect(preview()).toBeNull();

        await choose();
        await waitFor(() => expect(preview()).toBeTruthy());
        await click('Remove photo');
        expect(preview()).toBeNull();
        await save();
        await screen.findByRole('list', { name: 'Places' });
        expect(calls.some((call) => call.path.endsWith('/photo'))).toBe(false);
    });
});

describe('address search', () => {
    const match = (title: string, detail: string, lat: number) => ({
        title,
        detail,
        addressText: `${title}, ${detail}`,
        lat,
        lng: -121.8,
    });
    const found = {
        '/api/addresses/search': {
            body: {
                matches: [
                    match('Suttle Lake', 'Jefferson County, OR', 44.42),
                    match('Suttle Lake Road', 'Sisters, OR', 44.41),
                ],
            },
        },
    };
    const box = () =>
        screen.findByRole<HTMLInputElement>('combobox', {
            name: 'Search for a place or address',
        });
    // Not the category picker's options.
    const options = async () =>
        within(
            await screen.findByRole('listbox', { name: 'Matches' }),
        ).getAllByRole('option');
    const noList = () =>
        expect(screen.queryByRole('listbox', { name: 'Matches' })).toBeNull();

    it('sets the pin and the address from a match', async () => {
        const { calls, posts } = open(found);
        await userEvent.type(await box(), 'suttle');
        const [first] = await options();
        expect(screen.getByRole('status').textContent).toBe('2 matches');
        await userEvent.click(first as HTMLElement);
        expect((await field('Pin')).value).toBe('44.42, -121.8');
        expect(screen.getByText('Pin at 44.42, -121.8')).toBeTruthy();
        expect((await field('Address (optional)')).value).toBe(
            'Suttle Lake, Jefferson County, OR',
        );
        noList();
        // Once, after the typing paused, and the form wasn't saved.
        expect(
            calls.filter(({ path }) => path === '/api/addresses/search'),
        ).toHaveLength(1);
        expect(posts()).toHaveLength(0);
    });

    it('works by keyboard', async () => {
        const { posts } = open(found);
        const input = await box();
        // Enter with nothing to choose does nothing.
        await userEvent.type(input, 'su{Enter}');
        expect(posts()).toHaveLength(0);
        expect(screen.queryByText('Use 1 to 100 characters.')).toBeNull();

        await userEvent.type(input, 'ttle');
        const [first, second] = await options();
        await userEvent.keyboard('{ArrowUp}');
        expect(input.getAttribute('aria-activedescendant')).toBe(second?.id);
        await userEvent.keyboard('{ArrowDown}');
        expect(first?.getAttribute('aria-selected')).toBe('true');
        await userEvent.keyboard('{Escape}');
        noList();
        await userEvent.keyboard('{ArrowDown}');
        await options();
        await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
        expect((await field('Pin')).value).toBe('44.41, -121.8');
    });

    it('says when nothing matches, and when it isn’t working', async () => {
        let down = false;
        open({
            '/api/addresses/search': () =>
                down
                    ? refusal(503, 'address_search_unavailable')
                    : { body: { matches: [] } },
        });
        await userEvent.type(await box(), 'zzz');
        expect(await screen.findByText(/^No matches/)).toBeTruthy();
        down = true;
        await userEvent.type(await box(), 'z');
        expect(
            await screen.findByText(/^Address search isn’t working/),
        ).toBeTruthy();
    });
});

describe('the place form', () => {
    it('saves a place and shows it on its category page', async () => {
        const { posts, router } = open({}, `/categories/${hikes.id}`);
        await userEvent.click(
            await screen.findByRole('link', { name: 'Add a place' }),
        );
        await fillIn();
        expect((await field('Pin')).value).toBe('44.42, -121.8');
        expect(screen.getByText('Pin at 44.42, -121.8')).toBeTruthy();
        await userEvent.type(
            await field('Address (optional)'),
            ' Sisters, Oregon ',
        );
        const date = await field('Date visited');
        await userEvent.clear(date);
        await userEvent.type(date, '2026-07-04');
        await userEvent.type(
            await field('Description (optional)'),
            'Go early.',
        );
        await save();

        const list = await screen.findByRole('list', { name: 'Places' });
        expect(within(list).getByText('Tam McArthur Rim')).toBeTruthy();
        expect(list.querySelector('time')?.dateTime).toBe('2026-07-04');
        expect(router.state.location.pathname).toBe(`/categories/${hikes.id}`);
        expect(posts()).toHaveLength(1);
        expect(posts()[0]?.body).toMatchObject({
            title: 'Tam McArthur Rim',
            categoryId: hikes.id,
            lat: 44.42,
            lng: -121.8,
            addressText: 'Sisters, Oregon',
            visitedOn: '2026-07-04',
            description: 'Go early.',
        });
    });

    it('starts on today, in the person’s own time zone', async () => {
        open();
        const now = new Date();
        const [year, month, day] = (await field('Date visited')).value
            .split('-')
            .map(Number);
        expect([year, month, day]).toEqual([
            now.getFullYear(),
            now.getMonth() + 1,
            now.getDate(),
        ]);
    });

    it('checks the fields before sending, and goes to the first wrong one', async () => {
        const { posts } = open();
        await save();
        expect(screen.getByText('Use 1 to 100 characters.')).toBeTruthy();
        expect(screen.getByText('Choose a category.')).toBeTruthy();
        expect(screen.getByText(/^Drop a pin on the map/)).toBeTruthy();
        expect(document.activeElement).toBe(await field('Title'));
        expect(posts()).toHaveLength(0);
    });

    it('pins typed coordinates once they’re finished', async () => {
        open();
        const pin = await field('Pin');
        await userEvent.type(pin, '44.1, -121.6');
        expect(screen.queryByText(/^Pin at/)).toBeNull();
        await userEvent.tab();
        expect(await screen.findByText('Pin at 44.1, -121.6')).toBeTruthy();
        await userEvent.clear(pin);
        await userEvent.type(pin, 'by the lake');
        await save();
        expect(screen.getByText(/^Use latitude, then longitude/)).toBeTruthy();
    });

    it('pins the device’s location', async () => {
        open();
        await field('Title');
        stubLocation((found) =>
            found({ coords: { latitude: 44.123456789, longitude: -121.5 } }),
        );
        await click('Use my location');
        expect((await field('Pin')).value).toBe('44.123457, -121.5');
    });

    it('fills in the address there, but never over one typed', async () => {
        let addressText: string | null = 'Deschutes County, Oregon';
        open({ '/api/addresses/at': () => ({ body: { addressText } }) });
        await field('Title');
        stubLocation((found) =>
            found({ coords: { latitude: 44.1, longitude: -121.6 } }),
        );
        const address = await field('Address (optional)');
        await click('Use my location');
        await waitFor(() =>
            expect(address.value).toBe('Deschutes County, Oregon'),
        );
        await userEvent.clear(address);
        await userEvent.type(address, 'By the creek');
        addressText = 'Somewhere else';
        await click('Use my location');
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(address.value).toBe('By the creek');
    });

    it('says so when location is turned off', async () => {
        open();
        await field('Title');
        stubLocation((_found, failed) => failed({ code: 1 }));
        await click('Use my location');
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /^Location is turned off/,
        );
    });

    it('adds a new category with the place, once', async () => {
        const caves: Category = {
            ...hikes,
            id: newId(),
            name: 'Caves',
            color: 'purple',
            isDefault: false,
            sortOrder: 3,
        };
        let down = true;
        const { calls, posts, router } = open({
            '/api/categories': (_body, method) =>
                method === 'POST'
                    ? { status: 201, body: caves }
                    : { body: { categories: defaultCategories } },
            '/api/places': (body, method) => {
                if (method !== 'POST') return { body: { places: [] } };
                return down
                    ? refusal(500, 'internal')
                    : { status: 201, body: savedFrom(body) };
            },
        });
        await fillIn();
        await userEvent.selectOptions(
            screen.getByLabelText('Category'),
            'New category…',
        );
        await userEvent.type(await field('New category’s name'), ' Caves ');
        await userEvent.click(screen.getByRole('radio', { name: 'Purple' }));
        await save();
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /went wrong/,
        );
        down = false;
        await save();
        await vi.waitFor(() =>
            expect(router.state.location.pathname).toBe(
                `/categories/${caves.id}`,
            ),
        );
        const added = calls.filter(
            (call) => call.path === '/api/categories' && call.method === 'POST',
        );
        expect(added.map((call) => call.body)).toEqual([
            { name: 'Caves', color: 'purple' },
        ]);
        // The same id both times, so the API can tell it's a retry.
        const ids = posts().map((call) => (call.body as Place).id);
        expect(ids).toHaveLength(2);
        expect(new Set(ids).size).toBe(1);
    });

    it('keeps corrections made after a try whose answer was lost', async () => {
        let first: Place | undefined;
        const edits: unknown[] = [];
        const replies: Replies = {
            '/api/places': (body, method) => {
                if (method !== 'POST') return { body: { places: [] } };
                if (first !== undefined) return { body: first };
                first = savedFrom(body);
                replies[`/api/places/${first.id}`] = (changes) => {
                    edits.push(changes);
                    return { body: { ...first, ...(changes as object) } };
                };
                return refusal(503, 'unavailable');
            },
        };
        // The harness reads its replies as given, so spread can't be used.
        const calls = stubApi(replies, signedInUser);
        renderAt(fromHikes);
        await fillIn();
        await save();
        await screen.findByRole('alert');
        await userEvent.type(await field('Title'), ' at dawn');
        await save();
        expect(
            await screen.findByRole('heading', { level: 1, name: 'Hikes' }),
        ).toBeTruthy();
        expect(edits).toMatchObject([{ title: 'Tam McArthur Rim at dawn' }]);
        expect(calls.filter((call) => call.method === 'PATCH')).toHaveLength(1);
    });

    it.each([
        ['plan_limit', 403, /free plan includes 50 places/],
        ['category_not_found', 404, /category no longer exists/],
    ])('explains a refusal: %s', async (code, status, message) => {
        open(
            {
                '/api/places': (_body, method) =>
                    method === 'POST'
                        ? refusal(status, code)
                        : { body: { places: [] } },
            },
            fromHikes,
        );
        await fillIn();
        await save();
        expect((await screen.findByRole('alert')).textContent).toMatch(message);
        expect((await field('Title')).value).toBe('Tam McArthur Rim');
    });

    it('sends a signed-out visitor to sign in, and back here after', async () => {
        stubApi();
        const router = renderAt(fromHikes);
        await vi.waitFor(() =>
            expect(router.state.location.pathname).toBe('/sign-in'),
        );
        expect(router.state.location.search).toBe(
            `?redirect=${encodeURIComponent(fromHikes)}`,
        );
    });
});

describe('the places on a category page', () => {
    it('are only that category’s', async () => {
        const place = (title: string, categoryId: string) =>
            savedFrom({
                id: newId(),
                categoryId,
                title,
                description: '',
                lat: 44,
                lng: -121,
                addressText: null,
                visitedOn: '2026-07-04',
                capturedAt: '2026-07-04T18:30:00.000Z',
            });
        open(
            {
                '/api/places': {
                    body: {
                        places: [
                            place('Green Lakes', hikes.id),
                            place('Suttle Lake', campsites.id),
                        ],
                    },
                },
            },
            `/categories/${hikes.id}`,
        );
        expect(await screen.findByText('Green Lakes')).toBeTruthy();
        expect(screen.queryByText('Suttle Lake')).toBeNull();
    });
});

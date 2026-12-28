import { type Category, newId, type Note, type Place } from '@wwt/shared';
import { screen, within } from '@testing-library/react';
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

// The place page and its notes, against a stubbed API that keeps what it's
// sent, and a stand-in for the map's canvas: jsdom has no WebGL.

vi.mock('../map/MapCanvas', () => {
    const MapCanvas = ({ label, pins }: MapProps) => (
        <div role="region" aria-label={label}>
            {pins.map((pin) => (
                <span key={pin.id}>
                    Pin at {pin.lat}, {pin.lng}
                </span>
            ))}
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

const lake: Place = {
    id: newId(),
    ownerId: signedInUser.id,
    categoryId: campsites.id,
    title: 'Suttle Lake',
    description: 'Site 12.\nBring a tarp.',
    lat: 44.42,
    lng: -121.8,
    addressText: 'Sisters, Oregon',
    visitedOn: '2026-07-04',
    imageKey: null,
    isFavorite: false,
    isSample: false,
    copiedFromPlaceId: null,
    capturedAt: '2026-07-04T18:30:00.000Z',
    createdAt: '2026-07-04T18:30:00.000Z',
};
const PATH = `/places/${lake.id}`;

const noteOf = (body: string): Note => ({
    id: newId(),
    placeId: lake.id,
    authorId: signedInUser.id,
    body,
    capturedAt: '2026-07-05T18:30:00.000Z',
    createdAt: '2026-07-05T18:30:00.000Z',
});

const refusal = (status: number, code: string) => ({
    status,
    body: { error: { code, message: 'Refused' } },
});

const open = (replies: Replies = {}, notes: Note[] = [], path = PATH) => {
    let place: Place | null = lake;
    const calls = stubApi(
        {
            '/api/places': () => ({
                body: { places: place === null ? [] : [place] },
            }),
            [`/api${PATH}`]: (body, method) => {
                if (method === 'DELETE') {
                    place = null;
                    return { status: 204 };
                }
                place = { ...lake, ...(body as object) };
                return { body: place };
            },
            [`/api${PATH}/favorite`]: (body) => {
                place = { ...lake, ...(body as object) };
                return { status: 204 };
            },
            [`/api${PATH}/notes`]: (body, method) =>
                method === 'POST'
                    ? {
                          status: 201,
                          body: { ...noteOf(''), ...(body as object) },
                      }
                    : { body: { notes } },
            ...replies,
        },
        signedInUser,
    );
    const sent = (method: string) =>
        calls.filter((call) => call.method === method);
    return { sent, router: renderAt(path) };
};

const click = async (name: string) =>
    userEvent.click(await screen.findByRole('button', { name }));
const heading = (name: string) =>
    screen.findByRole('heading', { level: 1, name });

describe('the place page', () => {
    it('opens from the dashboard and shows the place', async () => {
        const { router } = open({}, [], '/');
        await userEvent.click(
            await screen.findByRole('link', { name: 'Suttle Lake' }),
        );
        expect(await heading('Suttle Lake')).toBeTruthy();
        expect(router.state.location.pathname).toBe(PATH);
        expect(screen.getByText('Sisters, Oregon')).toBeTruthy();
        expect(screen.getByText(/Bring a tarp/)).toBeTruthy();
        expect(await screen.findByText('Pin at 44.42, -121.8')).toBeTruthy();
        expect(
            screen
                .getByRole('link', { name: 'Open in Google Maps' })
                .getAttribute('href'),
        ).toContain('query=44.42%2C+-121.8');
        expect(
            screen
                .getByRole('link', { name: 'Campsites' })
                .getAttribute('href'),
        ).toBe(
            `/?off=${defaultCategories
                .slice(1)
                .map(({ id }) => id)
                .join(',')}`,
        );
    });

    it('shows the photo, and removes it from the edit form', async () => {
        const withPhoto = { ...lake, imageKey: 'photos/me/1' };
        let saved: Place = withPhoto;
        const { sent } = open({
            '/api/places': () => ({ body: { places: [saved] } }),
            [`/api${PATH}`]: () => ({ body: withPhoto }),
            [`/api${PATH}/photo`]: () => {
                saved = lake;
                return { body: lake };
            },
        });
        const photo = await screen.findByAltText('Photo of Suttle Lake');
        expect(photo.getAttribute('src')).toBe(
            `/api${PATH}/photo/display?v=photos%2Fme%2F1`,
        );
        await click('Edit');
        await click('Remove photo');
        await click('Save changes');
        await heading('Suttle Lake');
        expect(screen.queryByAltText('Photo of Suttle Lake')).toBeNull();
        expect(sent('DELETE').map(({ path }) => path)).toEqual([
            `/api${PATH}/photo`,
        ]);
    });

    it('trades the photo for the map and back, and shows it whole', async () => {
        const withPhoto = { ...lake, imageKey: 'photos/me/1' };
        open({ '/api/places': { body: { places: [withPhoto] } } });
        const map = await screen.findByRole('region', {
            name: 'Map of Suttle Lake',
        });
        // Only a picture of a map while it's in the corner.
        expect(map.closest('[inert]')).toBeTruthy();
        await click('Show the whole photo');
        expect(
            screen.getByRole('button', {
                name: 'Show the whole photo',
                pressed: true,
            }),
        ).toBeTruthy();
        await click('Show the map');
        expect(map.isConnected).toBe(true);
        expect(map.closest('[inert]')).toBeNull();
        expect(
            screen.queryByRole('button', { name: 'Show the whole photo' }),
        ).toBeNull();
        await click('Show the photo');
        expect(map.closest('[inert]')).toBeTruthy();
    });

    it('leads with the map without a photo, and takes one there', async () => {
        let down = true;
        open({
            [`/api${PATH}/photo`]: () =>
                down
                    ? refusal(500, 'internal')
                    : { body: { ...lake, imageKey: 'photos/me/2' } },
        });
        const choose = async (type: string) =>
            userEvent
                .setup({ applyAccept: false })
                .upload(
                    await screen.findByLabelText('Photo file'),
                    new File(['x'], 'photo', { type }),
                );
        const alertText = async () =>
            (await screen.findByRole('alert')).textContent;

        await screen.findByRole('button', { name: 'Add a photo' });
        expect(
            screen.queryByRole('button', { name: 'Show the map' }),
        ).toBeNull();
        await choose('text/plain');
        expect(await alertText()).toMatch(/couldn’t be read as a photo/);
        await choose('image/jpeg');
        await vi.waitFor(async () =>
            expect(await alertText()).toMatch(/went wrong/),
        );
        down = false;
        await choose('image/jpeg');
        const photo = await screen.findByAltText('Photo of Suttle Lake');
        expect(photo.getAttribute('src')).toContain('photos%2Fme%2F2');
        expect(
            screen.queryByRole('button', { name: 'Add a photo' }),
        ).toBeNull();
    });

    it('says when there is no such place', async () => {
        open({}, [], `/places/${newId()}`);
        expect(await heading('Place not found')).toBeTruthy();
    });

    it('stars the place at once, and keeps it', async () => {
        const { sent } = open();
        await click('Favorite');
        expect(
            await screen.findByRole('button', {
                name: 'Favorite',
                pressed: true,
            }),
        ).toBeTruthy();
        expect(sent('PUT').map((call) => call.body)).toEqual([
            { isFavorite: true },
        ]);
    });

    it('puts the star back when saving it fails', async () => {
        open({ [`/api${PATH}/favorite`]: refusal(500, 'internal') });
        await click('Favorite');
        expect((await screen.findByRole('alert')).textContent).toMatch(
            /went wrong/,
        );
        expect(
            screen.getByRole('button', { name: 'Favorite', pressed: false }),
        ).toBeTruthy();
    });

    it('edits the place, starting from what it has', async () => {
        const { sent } = open();
        await click('Edit');
        const title = await screen.findByLabelText<HTMLInputElement>('Title');
        expect(title.value).toBe('Suttle Lake');
        expect(screen.getByLabelText<HTMLInputElement>('Pin').value).toBe(
            '44.42, -121.8',
        );
        await userEvent.clear(title);
        await userEvent.type(title, 'Suttle Lake Lodge');
        await userEvent.clear(screen.getByLabelText('Address (optional)'));
        await userEvent.selectOptions(
            screen.getByLabelText('Category'),
            hikes.id,
        );
        await click('Save changes');
        expect(await heading('Suttle Lake Lodge')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Hikes' })).toBeTruthy();
        expect(sent('PATCH').map((call) => call.body)).toEqual([
            {
                categoryId: hikes.id,
                title: 'Suttle Lake Lodge',
                description: 'Site 12.\nBring a tarp.',
                lat: 44.42,
                lng: -121.8,
                addressText: null,
                visitedOn: '2026-07-04',
            },
        ]);
    });

    it('deletes the place after confirming, and goes home', async () => {
        const { sent, router } = open();
        await click('Delete place…');
        expect(sent('DELETE')).toHaveLength(0);
        await click('Delete place');
        expect(await heading('Your places')).toBeTruthy();
        expect(await screen.findByText(/^Nothing yet/)).toBeTruthy();
        expect(router.state.location.pathname).toBe('/');
    });
});

describe('the notes on a place', () => {
    const list = () => screen.findByRole('list', { name: 'Notes' });

    it('are added above the others, and leave the form empty', async () => {
        open({}, [noteOf('Loud loons.')]);
        await list();
        await userEvent.type(
            screen.getByLabelText('Add a note'),
            ' Site 14 is better. ',
        );
        await click('Add note');
        await screen.findByText('Site 14 is better.');
        const items = within(await list()).getAllByRole('listitem');
        expect(items[0]?.textContent).toMatch(/Site 14/);
        expect(items[1]?.textContent).toMatch(/Loud loons/);
        expect(
            screen.getByLabelText<HTMLTextAreaElement>('Add a note').value,
        ).toBe('');
    });

    it('show once one is added while they were still loading', async () => {
        const saved: Note[] = [];
        open({
            [`/api${PATH}/notes`]: (body, method) => {
                if (method !== 'POST') return { body: { notes: saved } };
                const note = { ...noteOf(''), ...(body as object) };
                saved.push(note);
                return { status: 201, body: note };
            },
        });
        // The first load never answers, as on a poor connection.
        const answer = globalThis.fetch;
        let stalled = false;
        vi.stubGlobal('fetch', (input: string, init?: RequestInit) => {
            if (!stalled && !init?.method && input.endsWith('/notes')) {
                stalled = true;
                return new Promise(() => {});
            }
            return answer(input, init);
        });
        await userEvent.type(
            await screen.findByLabelText('Add a note'),
            'Loud loons.',
        );
        expect(screen.getByText('Loading notes…')).toBeTruthy();
        await click('Add note');
        expect((await list()).textContent).toMatch(/Loud loons/);
    });

    it('keep one id while retrying, and what was typed', async () => {
        let down = true;
        const { sent } = open({
            [`/api${PATH}/notes`]: (body, method) => {
                if (method !== 'POST') return { body: { notes: [] } };
                return down
                    ? refusal(503, 'unavailable')
                    : { body: { ...noteOf(''), ...(body as object) } };
            },
        });
        await userEvent.type(
            await screen.findByLabelText('Add a note'),
            'Loud loons.',
        );
        await click('Add note');
        await screen.findByRole('alert');
        down = false;
        await click('Add note');
        await list();
        const ids = sent('POST').map((call) => (call.body as Note).id);
        expect(ids).toHaveLength(2);
        expect(new Set(ids).size).toBe(1);
    });

    it('refuse to be empty', async () => {
        const { sent } = open();
        await click('Add note');
        expect(screen.getByText('Use 1 to 5,000 characters.')).toBeTruthy();
        expect(sent('POST')).toHaveLength(0);
    });

    it('can be edited and deleted', async () => {
        const note = noteOf('Loud loons.');
        const { sent } = open(
            {
                [`/api${PATH}/notes/${note.id}`]: (body, method) =>
                    method === 'DELETE'
                        ? { status: 204 }
                        : { body: { ...note, ...(body as object) } },
            },
            [note],
        );
        await click('Edit note');
        await userEvent.type(screen.getByLabelText('Edit note'), ' Owls too.');
        await click('Save note');
        expect(await screen.findByText('Loud loons. Owls too.')).toBeTruthy();
        await click('Delete note…');
        expect(sent('DELETE')).toHaveLength(0);
        await click('Delete note');
        await vi.waitFor(() =>
            expect(screen.queryByText(/Loud loons/)).toBeNull(),
        );
    });

    it('offer a retry when they can’t be loaded', async () => {
        let down = true;
        open({
            [`/api${PATH}/notes`]: () =>
                down
                    ? refusal(400, 'invalid_request')
                    : { body: { notes: [noteOf('Loud loons.')] } },
        });
        expect((await screen.findByRole('alert')).textContent).toBe(
            'Couldn’t load the notes.',
        );
        down = false;
        await click('Try again');
        expect(await screen.findByText('Loud loons.')).toBeTruthy();
    });
});

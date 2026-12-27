import { newId, type Place } from '@wwt/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import {
    defaultCategories,
    renderAt,
    signedInUser,
    stubApi,
} from '../test/harness';

// The favorites filter on a category's list.

const [campsites, hikes] = defaultCategories.map(({ id }) => id);

const place = (
    title: string,
    isFavorite: boolean,
    categoryId = campsites ?? '',
): Place => ({
    id: newId(),
    ownerId: signedInUser.id,
    categoryId,
    title,
    description: '',
    lat: 44.42,
    lng: -121.8,
    addressText: null,
    visitedOn: '2026-07-04',
    imageKey: null,
    isFavorite,
    isSample: false,
    copiedFromPlaceId: null,
    capturedAt: '2026-07-04T18:30:00.000Z',
    createdAt: '2026-07-04T18:30:00.000Z',
});

const open = (places: Place[], search = '') => {
    stubApi({ '/api/places': { body: { places } } }, signedInUser);
    return renderAt(`/categories/${campsites}${search}`);
};
const titles = async () =>
    within(await screen.findByRole('list', { name: 'Places' }))
        .getAllByRole('link')
        .map((link) => link.textContent);

describe('the favorites filter', () => {
    it('is read from the address, within the category', async () => {
        open(
            [
                place('Suttle Lake', false),
                place('Smith Rock', true),
                place('Tam McArthur Rim', true, hikes),
            ],
            '?favorites=1',
        );
        expect(await titles()).toEqual(['Smith Rock']);
        await userEvent.click(
            screen.getByRole('button', {
                name: 'Favorites only',
                pressed: true,
            }),
        );
        expect(await titles()).toEqual(['Suttle Lake', 'Smith Rock']);
    });

    it('keeps the rest of the address', async () => {
        const router = open([place('Suttle Lake', true)], '?sort=title');
        await userEvent.click(
            await screen.findByRole('button', { name: 'Favorites only' }),
        );
        expect(router.state.location.search).toBe('?sort=title&favorites=1');
    });

    it('says so when nothing here is a favorite', async () => {
        open([place('Suttle Lake', false)], '?favorites=1');
        expect(await screen.findByText(/^No favorites here yet/)).toBeTruthy();
        expect(screen.queryByRole('list', { name: 'Places' })).toBeNull();
    });

    it('isn’t offered in an empty category', async () => {
        open([place('Tam McArthur Rim', true, hikes)], '?favorites=1');
        expect(await screen.findByText('No places here yet.')).toBeTruthy();
        expect(
            screen.queryByRole('button', { name: 'Favorites only' }),
        ).toBeNull();
    });
});

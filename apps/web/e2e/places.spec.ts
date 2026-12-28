import { newId } from '@wwt/shared';
import { expect, test } from '@playwright/test';
import { signInAsNewUser, startPlaceIn } from './test-user';

test('a new user adds a place by tapping the map, edits and deletes it', async ({
    page,
}) => {
    await signInAsNewUser(page);
    await startPlaceIn(page, 'Hikes');

    await page.getByLabel('Title').fill('Suttle Lake loop');
    const pin = page.getByRole('textbox', { name: 'Pin' });
    const map = page.getByRole('region', { name: 'Map to drop a pin on' });
    const marker = map.getByRole('img', { name: 'Pin' });

    // Typed coordinates move the map there; a tap then moves the pin, and
    // the map stays where it is.
    await pin.fill('44.42, -121.8');
    await pin.blur();
    await expect(marker).toBeVisible();
    await map.click({ position: { x: 60, y: 200 } });
    await expect(pin).not.toHaveValue('44.42, -121.8');
    await expect(pin).toHaveValue(/^44\.\d+, -121\.\d+$/);
    const [frame, dot] = [await map.boundingBox(), await marker.boundingBox()];
    // The marker's point is the middle of its bottom edge.
    const x = (dot?.x ?? 0) + (dot?.width ?? 0) / 2 - (frame?.x ?? 0);
    expect(Math.abs(x - 60)).toBeLessThan(4);

    await page.getByRole('button', { name: 'Save place' }).click();
    const places = page.getByRole('list', { name: 'Places' });
    await expect(places).toContainText('Suttle Lake loop');
    // Saved, not only shown.
    await page.reload();
    await expect(places).toContainText('Suttle Lake loop');

    // From the home page's map to the place, without reloading the app.
    await page.getByRole('link', { name: 'Where Was That' }).click();
    const home = page.getByRole('region', { name: 'Map of your places' });
    await home
        .getByRole('button', { name: 'Suttle Lake loop (Hikes)' })
        .click();
    await page
        .getByRole('region', { name: 'Suttle Lake loop' })
        .getByRole('link', { name: 'View place' })
        .click();
    const title = page.getByRole('heading', { level: 1 });
    await expect(title).toHaveText('Suttle Lake loop');

    await page.getByRole('button', { name: 'Favorite' }).click();
    await page.getByLabel('Add a note').fill('Osprey by the dock.');
    await page.getByRole('button', { name: 'Add note' }).click();
    const notes = page.getByRole('list', { name: 'Notes' });
    await expect(notes).toContainText('Osprey by the dock.');

    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByLabel('Title').fill('Suttle Lake trail');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(title).toHaveText('Suttle Lake trail');

    // All of it saved.
    await page.reload();
    await expect(title).toHaveText('Suttle Lake trail');
    await expect(notes).toContainText('Osprey by the dock.');
    await expect(
        page.getByRole('button', { name: 'Favorite', pressed: true }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Delete…', exact: true }).click();
    await page.getByRole('button', { name: 'Delete place' }).click();
    await expect(page.getByText('No places here yet.')).toBeVisible();
});

test('searching for a place sets its pin and address', async ({ page }) => {
    // Geoapify isn't asked from tests; its answers are tested in apps/api.
    await page.route('**/api/addresses/search?*', (route) =>
        route.fulfill({
            json: {
                matches: [
                    {
                        title: 'Suttle Lake',
                        detail: 'Jefferson County, OR',
                        addressText: 'Suttle Lake, Jefferson County, OR',
                        lat: 44.4218,
                        lng: -121.7395,
                    },
                ],
            },
        }),
    );
    await signInAsNewUser(page);
    await page.getByRole('link', { name: 'Add a place' }).click();
    await page
        .getByRole('combobox', { name: 'Search for a place or address' })
        .fill('suttle');
    await page.getByRole('option', { name: 'Suttle Lake' }).click();
    await expect(page.getByRole('textbox', { name: 'Pin' })).toHaveValue(
        '44.4218, -121.7395',
    );
    await expect(page.getByLabel('Address (optional)')).toHaveValue(
        'Suttle Lake, Jefferson County, OR',
    );
    await expect(
        page
            .getByRole('region', { name: 'Map to drop a pin on' })
            .getByRole('img', { name: 'Pin' }),
    ).toBeVisible();
});

test('the device’s location becomes the pin', async ({ page, context }) => {
    await page.route('**/api/addresses/at?*', (route) =>
        route.fulfill({ json: { addressText: 'Jefferson County, Oregon' } }),
    );
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 44.42, longitude: -121.8 });
    await signInAsNewUser(page);
    await page.getByRole('link', { name: 'Add a place' }).click();
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.getByRole('textbox', { name: 'Pin' })).toHaveValue(
        '44.42, -121.8',
    );
    await expect(page.getByLabel('Address (optional)')).toHaveValue(
        'Jefferson County, Oregon',
    );
});

test('the favorites filter works on the map and in lists', async ({ page }) => {
    await signInAsNewUser(page);
    const statuses = await page.evaluate(
        async ([lake, rock]) => {
            const list = await fetch('/api/categories');
            const { categories } = (await list.json()) as {
                categories: { id: string }[];
            };
            const put = (path: string, method: string, body: unknown) =>
                fetch(path, {
                    method,
                    headers: { 'content-type': 'application/json' },
                    body: JSON.stringify(body),
                }).then((res) => res.status);
            const add = (id: string | undefined, title: string, lat: number) =>
                put('/api/places', 'POST', {
                    id,
                    categoryId: categories[0]?.id,
                    title,
                    lat,
                    lng: -121.8,
                    visitedOn: '2026-07-04',
                    capturedAt: '2026-07-04T18:30:00.000Z',
                });
            return [
                await add(lake, 'Suttle Lake', 44.42),
                await add(rock, 'Smith Rock', 44.36),
                await put(`/api/places/${rock}/favorite`, 'PUT', {
                    isFavorite: true,
                }),
            ];
        },
        [newId(), newId()],
    );
    expect(statuses.every((status) => status < 300)).toBe(true);

    await page.reload();
    const map = page.getByRole('region', { name: 'Map of your places' });
    const lake = map.getByRole('button', { name: 'Suttle Lake' });
    const rock = map.getByRole('button', { name: 'Smith Rock' });
    const filter = page.getByRole('button', { name: 'Favorites only' });
    await expect(lake).toBeVisible();
    await filter.click();
    await expect(lake).toBeHidden();
    await expect(rock).toBeVisible();

    // Kept through a reload, and undone by Back.
    await page.reload();
    await expect(rock).toBeVisible();
    await expect(lake).toBeHidden();
    await page.goBack();
    await expect(lake).toBeVisible();

    const campsites = await page.evaluate(async () => {
        const res = await fetch('/api/categories');
        const list = (await res.json()) as { categories: { id: string }[] };
        return list.categories[0]?.id;
    });
    await page.goto(`/categories/${campsites}`);
    const list = page.getByRole('list', { name: 'Places' });
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await filter.click();
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(list).toContainText('Smith Rock');
});

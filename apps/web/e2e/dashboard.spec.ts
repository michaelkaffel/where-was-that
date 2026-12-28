import { newId } from '@wwt/shared';
import { expect, type Page, test } from '@playwright/test';
import { openPlace, signInAsNewUser } from './test-user';

// The dashboard's layout, which only a real browser has: the map with the
// panel beside it, or on a phone the sheet over it (DESIGN.md, Dashboard).

/** Signs in and adds more places than fit on the screen. */
const signInWithPlaces = async (page: Page) => {
    await signInAsNewUser(page);
    const statuses = await page.evaluate(
        async (ids) => {
            const list = await fetch('/api/categories');
            const { categories } = (await list.json()) as {
                categories: { id: string }[];
            };
            return Promise.all(
                ids.map(async (id, index) => {
                    const res = await fetch('/api/places', {
                        method: 'POST',
                        headers: { 'content-type': 'application/json' },
                        body: JSON.stringify({
                            id,
                            categoryId: categories[0]?.id,
                            title: `Place ${index}`,
                            lat: 44 + index / 10,
                            lng: -121.8,
                            visitedOn: '2026-07-04',
                            capturedAt: '2026-07-04T18:30:00.000Z',
                        }),
                    });
                    return res.status;
                }),
            );
        },
        Array.from({ length: 12 }, () => newId()),
    );
    expect(statuses.every((status) => status === 201)).toBe(true);
    await page.reload();
    await expect(rows(page)).toHaveCount(12);
};
const rows = (page: Page) =>
    page.getByRole('list', { name: 'Places' }).getByRole('listitem');

const boxOf = async (page: Page, role: 'link' | 'region', name: string) => {
    const box = await page.getByRole(role, { name, exact: true }).boundingBox();
    if (box === null) throw new Error(`${name} isn't shown`);
    return box;
};
/** What's behind the logo: the bar, or nothing of its own. */
const isBar = (page: Page, wide: boolean) =>
    page
        .getByRole('banner')
        .evaluate(
            (header, inPanel) =>
                getComputedStyle(
                    inPanel ? (header.querySelector('a') ?? header) : header,
                ).backgroundColor !== 'rgba(0, 0, 0, 0)',
            wide,
        );

test('beside the map, only the panel scrolls, and gets the bar', async ({
    page,
}) => {
    await page.setViewportSize({ width: 1200, height: 700 });
    await signInWithPlaces(page);
    const map = await boxOf(page, 'region', 'Map of your places');
    expect(map).toEqual({ x: 392, y: 0, width: 808, height: 700 });
    expect(await isBar(page, true)).toBe(false);

    const account = page.getByRole('button', { name: /^Account menu for/ });
    const before = await account.boundingBox();
    await rows(page).last().scrollIntoViewIfNeeded();
    await expect.poll(() => isBar(page, true)).toBe(true);
    // The buttons still float over the map, and the map hasn't moved.
    expect(await account.boundingBox()).toEqual(before);
    expect(await boxOf(page, 'region', 'Map of your places')).toEqual(map);

    // The tabs are right under the bar, and a new tab starts at its top.
    const bar = await boxOf(page, 'link', 'Where Was That');
    expect(bar.width).toBe(392);
    const tabs = page.getByRole('tablist');
    expect((await tabs.boundingBox())?.y).toBe(bar.height);

    // What the keyboard reaches isn't under either.
    const first = page.getByRole('button', { name: 'Campsites', exact: true });
    await first.focus();
    const tabsBox = await tabs.boundingBox();
    expect((await first.boundingBox())?.y).toBeGreaterThanOrEqual(
        (tabsBox?.y ?? Infinity) + (tabsBox?.height ?? 0),
    );
});

test('a place’s page has the way back to all of them', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 700 });
    await signInWithPlaces(page);
    await page.getByRole('link', { name: 'Place 3', exact: true }).click();
    await openPlace(page, 'Place 3');
    const back = page.getByRole('link', { name: 'All places' });
    const logo = page.getByRole('link', { name: 'Where Was That' });
    const [under, above] = [await back.boundingBox(), await logo.boundingBox()];
    expect(under?.y).toBeGreaterThan(above?.y ?? Infinity);
    // In the bar beside the logo once the panel scrolls.
    await page
        .getByRole('button', { name: 'Delete place…' })
        .scrollIntoViewIfNeeded();
    await expect.poll(async () => (await back.boundingBox())?.y).toBe(0);

    // On a phone it's there instead of the logo, before and after.
    await page.setViewportSize({ width: 390, height: 800 });
    await expect(logo).toBeHidden();
    await expect(back).toBeInViewport({ ratio: 1 });
    await back.click();
    await expect(page.getByRole('tablist')).toBeVisible();
});

test('beside the map, a row shows its place there', async ({ page }) => {
    await page.setViewportSize({ width: 1200, height: 700 });
    await signInWithPlaces(page);
    const row = page.getByRole('link', { name: 'Place 3', exact: true });
    await row.click();
    const card = page.getByRole('region', { name: 'Place 3', exact: true });
    const link = card.getByRole('link', { name: 'View place' });
    await expect(link).toBeFocused();
    await expect(
        page
            .getByRole('region', { name: 'Map of your places' })
            .getByRole('button', { name: 'Place 3 (Campsites)' }),
    ).toHaveAttribute('aria-expanded', 'true');

    // Still picked on the way back from its page.
    await link.click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Place 3');
    await page.goBack();
    await expect(card).toBeVisible();
    await expect(row).toHaveAttribute('aria-current', 'true');
    await card.getByRole('button', { name: 'Close' }).click();
    await expect(card).toBeHidden();
});

test('on a phone, the sheet slides over the map, then gets the bar', async ({
    page,
}) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signInWithPlaces(page);
    const map = await boxOf(page, 'region', 'Map of your places');
    expect(map).toEqual({ x: 0, y: 0, width: 390, height: 384 });
    expect(await isBar(page, false)).toBe(false);

    await page.evaluate(() => window.scrollTo(0, 500));
    await expect.poll(() => isBar(page, false)).toBe(true);
    const header = await page.getByRole('banner').boundingBox();
    expect(header).toMatchObject({ x: 0, y: 0, width: 390 });
    expect((await page.getByRole('tablist').boundingBox())?.y).toBe(
        header?.height,
    );
    await expect(
        page.getByRole('link', { name: 'Add a place' }),
    ).toBeInViewport({ ratio: 1 });
    // Nothing pushes the page wider than the screen.
    expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => isBar(page, false)).toBe(false);

    // A row leads straight to its place.
    await page.getByRole('link', { name: 'Place 11', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Place 11',
    );
});

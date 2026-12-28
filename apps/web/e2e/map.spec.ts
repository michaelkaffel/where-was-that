import { newId } from '@wwt/shared';
import { expect, test } from '@playwright/test';
import { signInAsNewUser } from './test-user';

// The real map, on the sample in apps/api/test/fixtures, under the real
// Content-Security-Policy.

test('the home page maps the user’s places', async ({ page }) => {
    await page.addInitScript(() => {
        const seen: string[] = [];
        Object.assign(window, { cspViolations: seen });
        document.addEventListener('securitypolicyviolation', (event) => {
            seen.push(`${event.violatedDirective} ${event.blockedURI}`);
        });
    });
    await signInAsNewUser(page);
    const added = await page.evaluate(async (id) => {
        const list = await fetch('/api/categories');
        const { categories } = (await list.json()) as {
            categories: { id: string }[];
        };
        const res = await fetch('/api/places', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({
                id,
                categoryId: categories[0]?.id,
                title: 'Suttle Lake',
                lat: 44.42,
                lng: -121.8,
                visitedOn: '2026-07-04',
                capturedAt: '2026-07-04T18:30:00.000Z',
            }),
        });
        return res.status;
    }, newId());
    expect(added).toBe(201);

    // Zoomed to the pin: a detailed tile, not just the world. Tiles beside
    // the sample answer 204.
    const tile = page.waitForResponse(
        (res) =>
            /\/api\/map\/\d{8}\/12\//.test(res.url()) && res.status() === 200,
    );
    await page.reload();
    await tile;
    const map = page.getByRole('region', { name: 'Map of your places' });
    await expect(
        map.getByRole('button', { name: 'Suttle Lake' }),
    ).toBeVisible();
    // In its category's color, which the policy lets the page set.
    await expect(
        map
            .getByRole('button', { name: 'Suttle Lake (Campsites)' })
            .locator('path'),
    ).toHaveCSS('fill', 'rgb(231, 111, 81)');
    // The pin opens a card; Escape closes it and returns to the pin.
    const pin = map.getByRole('button', { name: 'Suttle Lake (Campsites)' });
    const link = page.getByRole('link', { name: 'View place' });
    await pin.press('Enter');
    await expect(link).toBeFocused();
    await link.press('Escape');
    await expect(link).toBeHidden();
    await expect(pin).toBeFocused();
    // The license's credit.
    await expect(map.getByText('OpenStreetMap')).toBeAttached();
    const violations = await page.evaluate(
        () => (window as unknown as { cspViolations: string[] }).cspViolations,
    );
    expect(violations).toEqual([]);
});

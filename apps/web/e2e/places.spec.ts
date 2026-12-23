import { expect, test } from '@playwright/test';
import { signInAsNewUser } from './test-user';

test('a new user adds a place by tapping the map', async ({ page }) => {
    await signInAsNewUser(page);
    await page.getByRole('link', { name: 'Hikes' }).click();
    await expect(page.getByText('No places here yet.')).toBeVisible();
    await page.getByRole('link', { name: 'Add a place' }).click();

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
});

test('the device’s location becomes the pin', async ({ page, context }) => {
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: 44.42, longitude: -121.8 });
    await signInAsNewUser(page);
    await page.getByRole('link', { name: 'Add a place' }).click();
    await page.getByRole('button', { name: 'Use my location' }).click();
    await expect(page.getByRole('textbox', { name: 'Pin' })).toHaveValue(
        '44.42, -121.8',
    );
});

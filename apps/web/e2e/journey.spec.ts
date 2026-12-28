import { expect, test } from '@playwright/test';
import {
    accountMenu,
    HASHING_TIMEOUT,
    openAccountMenu,
    signInAsNewUser,
} from './test-user';

// v1's user journey, from its feature/playwright-e2e branch: one person's
// whole time with the app. The details of each page have their own tests.

test('sign up, log in, add a place with a photo, delete it, delete the account', async ({
    page,
}) => {
    // Four passwords to hash, each waiting its turn (see HASHING_TIMEOUT).
    test.slow();

    const logIn = async () => {
        await page.getByRole('link', { name: 'Sign in' }).click();
        await page.getByLabel('Email').fill(email);
        await page.getByLabel('Password').fill(password);
        await page.getByRole('button', { name: 'Sign in' }).click();
    };

    const { email, password } = await signInAsNewUser(page);
    await openAccountMenu(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await logIn();
    await expect(accountMenu(page)).toBeVisible({
        timeout: HASHING_TIMEOUT,
    });

    await page.getByRole('link', { name: 'Hikes' }).click();
    await page.getByRole('link', { name: 'Add a place' }).click();
    await page.getByLabel('Title').fill('Suttle Lake loop');
    await page.getByLabel('Date visited').fill('2026-06-01');
    await page.getByRole('textbox', { name: 'Pin' }).fill('44.42, -121.8');
    await page.locator('input[type=file]').setInputFiles({
        name: 'IMG_1.jpg',
        mimeType: 'image/jpeg',
        // Any real JPEG will do.
        buffer: await page.screenshot({ type: 'jpeg' }),
    });
    await expect(
        page.getByRole('img', { name: 'The photo for this place' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Save place' }).click();
    await page.getByRole('link', { name: 'Suttle Lake loop' }).click();
    const photo = page.getByRole('img', { name: 'Photo of Suttle Lake loop' });
    await expect(photo).toBeVisible();
    const photoUrl = (await photo.getAttribute('src')) ?? '';
    expect((await page.request.get(photoUrl)).status()).toBe(200);

    await page.getByRole('button', { name: 'Delete…', exact: true }).click();
    await page.getByRole('button', { name: 'Delete place' }).click();
    await expect(page.getByText('No places here yet.')).toBeVisible();
    // Its photo went with it.
    expect((await page.request.get(photoUrl)).status()).toBe(404);

    await openAccountMenu(page);
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Delete my account…' }).click();
    await page.getByLabel('Your password').fill(password);
    await page.getByLabel('Type “delete” to confirm').fill('delete');
    await page
        .getByRole('button', { name: 'Delete my account', exact: true })
        .click();
    await expect(
        page.getByText('Your account and everything in it have been deleted.'),
    ).toBeVisible({ timeout: HASHING_TIMEOUT });

    // Signed out, and there's no account to go back to.
    await logIn();
    await expect(page.getByRole('alert')).toHaveText(
        'That email and password don’t match an account.',
        { timeout: HASHING_TIMEOUT },
    );
});

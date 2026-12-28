import { expect, test } from '@playwright/test';
import { signInAsNewUser } from './test-user';

test('a new user adds, turns off, renames and deletes a category', async ({
    page,
}) => {
    await signInAsNewUser(page);
    const shown = page
        .getByRole('list', { name: 'Categories shown' })
        .getByRole('button');
    await expect(shown).toHaveText(['All', 'Campsites', 'Hikes', 'Overlooks']);

    await page.getByRole('button', { name: 'New category' }).click();
    await page.getByLabel('New category’s name').fill('Hot springs');
    await page.getByRole('button', { name: 'Add category' }).click();
    const springs = shown.filter({ hasText: 'Hot springs' });
    await expect(springs).toHaveAttribute('aria-pressed', 'true');

    // Off, and still off after a reload.
    await springs.click();
    await expect(springs).toHaveAttribute('aria-pressed', 'false');
    await page.reload();
    await expect(springs).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'All categories' }).click();
    await expect(springs).toHaveAttribute('aria-pressed', 'true');

    await page.getByRole('button', { name: 'Edit categories' }).click();
    await page.getByRole('button', { name: 'Edit Hot springs' }).click();
    await page.getByLabel('Category name').fill('Swimming holes');
    await page.getByRole('radio', { name: 'Pink' }).check();
    await page.getByRole('button', { name: 'Save category' }).click();
    const renamed = shown.filter({ hasText: 'Swimming holes' });
    await expect(renamed).toBeVisible();
    // The name and color were saved.
    await page.reload();
    await expect(renamed).toBeVisible();
    await page.getByRole('button', { name: 'Edit categories' }).click();
    await page.getByRole('button', { name: 'Edit Swimming holes' }).click();
    await expect(page.getByRole('radio', { name: 'Pink' })).toBeChecked();
    await page.getByRole('button', { name: 'Cancel' }).click();

    await page.getByRole('button', { name: 'Delete Swimming holes…' }).click();
    await page.getByRole('button', { name: 'Delete category' }).click();
    await expect(shown).toHaveText(['All', 'Campsites', 'Hikes', 'Overlooks']);
});

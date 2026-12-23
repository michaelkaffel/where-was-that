import { expect, test } from '@playwright/test';
import { signInAsNewUser } from './test-user';

test('a new user adds, renames and deletes a category', async ({ page }) => {
    await signInAsNewUser(page);
    const links = page
        .getByRole('region', { name: 'Your categories' })
        .getByRole('link');
    await expect(links).toHaveText(['Campsites', 'Hikes', 'Overlooks']);

    await page.getByRole('button', { name: 'New category' }).click();
    await page.getByLabel('New category').fill('Hot springs');
    await page.getByRole('button', { name: 'Add category' }).click();
    await links.filter({ hasText: 'Hot springs' }).click();
    await expect(
        page.getByRole('heading', { name: 'Hot springs' }),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Category name').fill('Swimming holes');
    await page.getByRole('radio', { name: 'Pink' }).check();
    await page.getByRole('button', { name: 'Save category' }).click();
    const renamed = page.getByRole('heading', { name: 'Swimming holes' });
    await expect(renamed).toBeVisible();
    // The address holds the id, so it still works, and the name was saved.
    await page.reload();
    await expect(renamed).toBeVisible();

    await page.getByRole('button', { name: 'Edit' }).click();
    await expect(page.getByRole('radio', { name: 'Pink' })).toBeChecked();
    await page.getByRole('button', { name: 'Cancel' }).click();

    await page.getByRole('button', { name: 'Delete…' }).click();
    await page.getByRole('button', { name: 'Delete category' }).click();
    await expect(links).toHaveText(['Campsites', 'Hikes', 'Overlooks']);
});

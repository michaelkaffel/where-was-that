import { expect, test } from '@playwright/test';
import { openAccountMenu, signInAsNewUser } from './test-user';

test('the header stays in reach, and never hides what is focused', async ({
    page,
}) => {
    await signInAsNewUser(page);
    await openAccountMenu(page);
    await page.getByRole('link', { name: 'Settings' }).click();
    const header = page.getByRole('banner');
    await page
        .getByRole('button', { name: 'Delete my account…' })
        .scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(200);
    await expect(header).toBeInViewport({ ratio: 1 });

    // Just above the screen, where focusing it scrolls it back into view.
    const field = page.getByLabel('Name', { exact: true });
    await field.evaluate((element) => {
        const { bottom } = element.getBoundingClientRect();
        window.scrollBy(0, bottom);
        (element as HTMLElement).focus();
    });
    const top = (await field.boundingBox())?.y ?? 0;
    expect(top).toBeGreaterThanOrEqual(
        (await header.boundingBox())?.height ?? Infinity,
    );

    // A page opened from halfway down another starts at its top.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.getByRole('link', { name: 'Where Was That' }).click();
    await expect(
        page.getByRole('heading', { name: 'Your places' }),
    ).toBeInViewport();
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

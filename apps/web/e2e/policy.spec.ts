import { expect, test } from '@playwright/test';

const TITLE = 'Privacy and accessibility';

test('the footer opens the policy over the page, at the right part', async ({
    page,
}) => {
    await page.goto('/');
    const link = page.getByRole('link', { name: 'Accessibility' });
    await link.click();
    const dialog = page.getByRole('dialog', { name: TITLE });
    await expect(
        dialog.getByRole('heading', { name: 'Accessibility', exact: true }),
    ).toBeInViewport();
    // Scrolled inside the pop-up, whose top stays put.
    await expect(dialog.getByRole('button', { name: 'Close' })).toBeInViewport({
        ratio: 1,
    });
    await expect(page).toHaveURL('/');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // From the top this time, and closed by a click beside it.
    await page.getByRole('link', { name: 'Privacy' }).click();
    await expect(dialog.getByText(/^Last updated/)).toBeInViewport();
    await page.mouse.click(4, 4);
    await expect(dialog).toBeHidden();
});

test('the policy has an address of its own, down to its parts', async ({
    page,
}) => {
    await page.goto('/privacy#accessibility');
    await expect(
        page.getByRole('heading', { name: 'Accessibility', exact: true }),
    ).toBeInViewport();
    await expect(
        page.getByRole('heading', { level: 1, name: TITLE }),
    ).not.toBeInViewport();
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
        ),
    ).toBeLessThanOrEqual(0);
});

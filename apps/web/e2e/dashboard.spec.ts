import { expect, test } from '@playwright/test';
import { signInAsNewUser } from './test-user';

test('the panes are one height, however much is in them', async ({ page }) => {
    await signInAsNewUser(page);
    const heights = async () => {
        const boxes = await Promise.all(
            ['Recently added', 'Friends', 'Activity'].map((name) =>
                page.getByRole('region', { name, exact: true }).boundingBox(),
            ),
        );
        return boxes.map((box) => box?.height);
    };
    await expect(
        page.getByText('Nothing yet. The places you add show up here.'),
    ).toBeVisible();
    const [first, ...rest] = await heights();
    expect(first).toBeGreaterThan(0);
    expect(rest).toEqual([first, first]);
});

test('on a phone, a pane closes and stays closed', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signInAsNewUser(page);
    const toggle = page.getByRole('button', { name: 'Activity section' });
    const content = page.getByRole('group', { name: 'Whose activity' });
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(content).toBeVisible();

    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(content).toBeHidden();
    await page.reload();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(content).toBeHidden();

    // Side by side, it's open and has nothing to close it.
    await page.setViewportSize({ width: 1200, height: 800 });
    await expect(content).toBeVisible();
    await expect(toggle).toBeHidden();

    await page.setViewportSize({ width: 390, height: 800 });
    await toggle.click();
    await expect(content).toBeVisible();
});

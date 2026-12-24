import { expect, type Locator, test } from '@playwright/test';
import { signInAsNewUser } from './test-user';

/** The shown photo's size and the color of its middle, once loaded. */
const inspect = (image: Locator) =>
    image.evaluate(async (element: HTMLImageElement) => {
        await element.decode();
        const canvas = document.createElement('canvas');
        canvas.width = element.naturalWidth;
        canvas.height = element.naturalHeight;
        const context = canvas.getContext('2d');
        if (context === null) throw new Error('No canvas');
        context.drawImage(element, 0, 0);
        const edge = context.getImageData(4, 128, 1, 1).data;
        const type = (await fetch(element.src)).headers.get('content-type');
        return {
            size: [element.naturalWidth, element.naturalHeight],
            edgeIsGreen: (edge[1] ?? 0) > 100 && (edge[0] ?? 255) < 60,
            type,
        };
    });

test('a profile photo is cropped square, shown and removed', async ({
    page,
}) => {
    await signInAsNewUser(page);
    await page.getByRole('link', { name: 'Settings' }).click();
    const field = page.getByRole('group', { name: 'Your photo' });
    await expect(field.getByText('TT')).toBeVisible();

    // Red at both ends, green in the middle square.
    const photo = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 800;
        const context = canvas.getContext('2d');
        if (context === null) throw new Error('No canvas');
        context.fillStyle = 'rgb(200 0 0)';
        context.fillRect(0, 0, 1600, 800);
        context.fillStyle = 'rgb(0 140 0)';
        context.fillRect(400, 0, 800, 800);
        return canvas.toDataURL('image/jpeg').split(',')[1] ?? '';
    });
    await page.locator('input[type=file]').setInputFiles({
        name: 'me.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from(photo, 'base64'),
    });
    const image = field.locator('img');
    await expect(image).toBeVisible();
    expect(await inspect(image)).toEqual({
        size: [256, 256],
        edgeIsGreen: true,
        type: 'image/webp',
    });

    // Saved, and in the header, which leads back here.
    await page.reload();
    await expect(image).toBeVisible();
    await expect(
        page.getByRole('link', { name: 'Your account' }).locator('img'),
    ).toBeVisible();

    await page.getByRole('button', { name: 'Remove photo' }).click();
    await expect(field.getByText('TT')).toBeVisible();
    await page.reload();
    await expect(field.getByText('TT')).toBeVisible();
});

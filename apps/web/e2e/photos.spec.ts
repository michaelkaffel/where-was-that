import { expect, type Page, test } from '@playwright/test';
import { openPlace, signInAsNewUser, startPlaceIn } from './test-user';

/**
 * A JPEG as a phone writes one: stored sideways, 2400 by 1200, with a tag
 * that says to turn it upright, and text standing in for private details.
 */
const phonePhoto = async (page: Page): Promise<Buffer> => {
    const base64 = await page.evaluate(() => {
        const canvas = document.createElement('canvas');
        canvas.width = 2400;
        canvas.height = 1200;
        const context = canvas.getContext('2d');
        if (context === null) throw new Error('No canvas');
        context.fillStyle = 'steelblue';
        context.fillRect(0, 0, 2400, 1200);
        return canvas.toDataURL('image/jpeg').split(',')[1] ?? '';
    });
    const jpeg = Buffer.from(base64, 'base64');
    const exif = Buffer.concat([
        Buffer.from('Exif\0\0MM\0*\0\0\0\x08\0\x01', 'latin1'),
        // Orientation (0x0112), one short: 6, turn it a quarter clockwise.
        Buffer.from([1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]),
        Buffer.from('SECRET-GPS'),
    ]);
    const header = Buffer.from([0xff, 0xe1, 0, exif.length + 2]);
    return Buffer.concat([jpeg.subarray(0, 2), header, exif, jpeg.subarray(2)]);
};

/** The shown image's own size, once it has loaded. */
const imageSize = async (page: Page, name: string) => {
    const image = page.getByRole('img', { name });
    await expect(image).toBeVisible();
    return image.evaluate(async (element: HTMLImageElement) => {
        await element.decode();
        return [element.naturalWidth, element.naturalHeight];
    });
};

test('a place gets a photo, upright and without its metadata', async ({
    page,
}) => {
    await signInAsNewUser(page);
    await startPlaceIn(page, 'Hikes');
    await page.getByLabel('Title').fill('Suttle Lake loop');
    await page.getByRole('textbox', { name: 'Pin' }).fill('44.42, -121.8');

    const file = page.locator('input[type=file]');
    await file.setInputFiles({
        name: 'notes.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from('not a photo'),
    });
    await expect(page.getByText(/couldn’t be read as a photo/)).toBeVisible();

    const photo = await phonePhoto(page);
    expect(photo.includes('SECRET-GPS')).toBe(true);
    await file.setInputFiles({
        name: 'IMG_1.jpg',
        mimeType: 'image/jpeg',
        buffer: photo,
    });
    expect(await imageSize(page, 'The photo for this place')).toEqual([
        800, 1600,
    ]);
    await page.getByRole('button', { name: 'Save place' }).click();

    // The small one in the list, the large one on the page.
    const thumbnail = page.getByRole('list', { name: 'Places' }).locator('img');
    await expect
        .poll(() =>
            thumbnail.evaluate((image: HTMLImageElement) => [
                image.naturalWidth,
                image.naturalHeight,
            ]),
        )
        .toEqual([200, 400]);
    await openPlace(page, 'Suttle Lake loop');
    expect(await imageSize(page, 'Photo of Suttle Lake loop')).toEqual([
        800, 1600,
    ]);

    const saved = await page
        .getByRole('img', { name: 'Photo of Suttle Lake loop' })
        .evaluate(async (image: HTMLImageElement) => {
            const res = await fetch(image.src);
            const text = new TextDecoder('latin1').decode(
                await res.arrayBuffer(),
            );
            return {
                type: res.headers.get('content-type'),
                secret: text.includes('SECRET-GPS'),
            };
        });
    // From iPhones too, which send a JPEG.
    expect(saved.type).toBe('image/webp');
    expect(saved.secret).toBe(false);

    // The map in the corner trades places with the photo, and is the real one.
    const map = page.getByRole('region', { name: 'Map of Suttle Lake loop' });
    const small = await map.boundingBox();
    await page.getByRole('button', { name: 'Show the map' }).click();
    await expect
        .poll(async () => (await map.boundingBox())?.width)
        .toBeGreaterThan((small?.width ?? Infinity) * 2);
    await expect(
        map.getByRole('img', { name: 'Suttle Lake loop' }),
    ).toBeInViewport({ ratio: 1 });
    await expect(map.getByRole('button', { name: 'Zoom in' })).toBeVisible();
    await page.getByRole('button', { name: 'Show the photo' }).click();
    await expect.poll(() => map.boundingBox()).toEqual(small);

    await page.getByRole('button', { name: 'Edit', exact: true }).click();
    await page.getByRole('button', { name: 'Remove photo' }).click();
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        'Suttle Lake loop',
    );
    await page.reload();
    await expect(page.getByRole('button', { name: 'Favorite' })).toBeVisible();
    await expect(
        page.getByRole('img', { name: 'Photo of Suttle Lake loop' }),
    ).toHaveCount(0);

    // Without one the page asks for it, and saves it as soon as it's chosen.
    await expect(
        page.getByRole('button', { name: 'Add a photo' }),
    ).toBeVisible();
    await file.setInputFiles({
        name: 'IMG_2.jpg',
        mimeType: 'image/jpeg',
        buffer: photo,
    });
    expect(await imageSize(page, 'Photo of Suttle Lake loop')).toEqual([
        800, 1600,
    ]);
});

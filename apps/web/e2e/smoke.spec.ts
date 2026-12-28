import { APP_NAME } from '@wwt/shared';
import { expect, test } from '@playwright/test';

// The app, the API and the hardening, as a browser meets them. Feature
// journeys (ported from v1's suite) join as the features land.

test('the app loads and reaches the API', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(APP_NAME);
    // Shown only once the API has said that nobody is signed in.
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('the landing page answers where each photo was', async ({ page }) => {
    await page.goto('/');
    const question = page.getByRole('heading', { level: 1 });
    await expect(question).toHaveText(
        'Where was that campsite with the palm trees?',
    );
    await page.getByRole('button', { name: 'swimming hole downtown' }).click();
    await expect(question).toHaveText('Where was that swimming hole downtown?');
    const photo = page.getByRole('img', {
        name: 'Photo of Barton Springs, Austin',
    });
    await expect(photo).toBeVisible();
    expect(
        await photo.evaluate((image: HTMLImageElement) => image.naturalWidth),
    ).toBe(1600);
    // Every picture is there, and nothing is wider than the screen.
    const pictures = page.locator('main img');
    for (const picture of await pictures.all()) {
        await picture.scrollIntoViewIfNeeded();
        await expect
            .poll(() =>
                picture.evaluate(
                    (image: HTMLImageElement) => image.naturalWidth,
                ),
            )
            .toBeGreaterThan(0);
    }
    expect(
        await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth,
        ),
    ).toBeLessThanOrEqual(0);
});

test('the Content Security Policy is sent and nothing breaks it', async ({
    page,
}) => {
    // Browsers fire securitypolicyviolation for anything the policy blocks.
    await page.addInitScript(() => {
        const seen: string[] = [];
        Object.assign(window, { cspViolations: seen });
        document.addEventListener('securitypolicyviolation', (event) => {
            seen.push(`${event.violatedDirective} ${event.blockedURI}`);
        });
    });

    const response = await page.goto('/');
    expect(response?.headers()['content-security-policy']).toContain(
        "script-src 'self'",
    );
    // Wait until the app has rendered and asked the API, then check.
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
    const violations = await page.evaluate(
        () => (window as unknown as { cspViolations: string[] }).cspViolations,
    );
    expect(violations).toEqual([]);
});

test('the brand font loads from our own origin', async ({ page }) => {
    const font = page.waitForResponse(/atkinson-hyperlegible.*\.woff2$/);
    await page.goto('/');
    const response = await font;
    expect(response.ok()).toBe(true);
    expect(new URL(response.url()).origin).toBe(new URL(page.url()).origin);
});

test('the browser tab icon is served', async ({ page, request }) => {
    await page.goto('/');
    const icons = page.locator(
        'link[rel="icon"], link[rel="apple-touch-icon"]',
    );
    await expect(icons).toHaveCount(3);
    for (const icon of await icons.all()) {
        const response = await request.get(
            (await icon.getAttribute('href')) ?? '',
        );
        // A missing file would get index.html instead.
        expect(response.headers()['content-type']).toMatch(/^image\//);
    }
});

test('client-side routes load the app', async ({ page }) => {
    await page.goto('/sign-in');
    await expect(
        page.getByRole('heading', { name: 'Welcome back' }),
    ).toBeVisible();
    await page.goto('/some/client/route');
    await expect(
        page.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible();
});

test('unknown API paths answer with a JSON 404', async ({ request }) => {
    const response = await request.get('/api/no-such-route');
    expect(response.status()).toBe(404);
    expect(await response.json()).toMatchObject({
        error: { code: 'not_found' },
    });
});

test('the API refuses writes from another site', async ({ request }) => {
    const response = await request.post('/api/health', {
        headers: {
            Origin: 'https://attacker.example',
            'Sec-Fetch-Site': 'cross-site',
        },
        data: {},
    });
    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({
        error: { code: 'cross_origin_request' },
    });
});

test('browser errors are reported to the API', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();

    const reported = page.waitForResponse('**/api/client-errors');
    // An uncaught exception, as a bug in the app would throw.
    await page.evaluate(() => {
        setTimeout(() => {
            throw new Error('e2e probe');
        });
    });
    const response = await reported;
    expect(response.status()).toBe(204);
    expect(response.request().postDataJSON()).toMatchObject({
        source: 'error',
        message: expect.stringContaining('e2e probe'),
        path: '/',
    });
});

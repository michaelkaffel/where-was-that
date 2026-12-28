import { expect, test } from '@playwright/test';

// A demo, from the button to its places, through the real Turnstile with its
// public test keys, which pass everyone (DESIGN.md, Demo mode). The demo's
// friends aren't seeded here; the API's tests cover them.

test.beforeEach(async ({ page }) => {
    // Its own caller, to stay under the per-IP limit (see auth.spec.ts). Only
    // for our API: Cloudflare refuses the header on Turnstile's script.
    const octet = () => Math.floor(Math.random() * 250);
    const ip = `198.19.${octet()}.${octet()}`;
    await page.route('**/api/auth/sign-in/demo', (route) =>
        route.continue({
            headers: { ...route.request().headers(), 'cf-connecting-ip': ip },
        }),
    );
});

test('a visitor starts a demo, finds its places and leaves', async ({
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
    await page.goto('/');
    await page.getByRole('button', { name: 'Try the demo' }).click();

    await expect(page.getByText('This is your own demo')).toBeVisible({
        timeout: 20_000,
    });
    await expect(page.getByText('Signed in as Demo Explorer')).toBeVisible();
    await expect(
        page.getByRole('link', { name: 'Swimming Holes' }),
    ).toBeVisible();
    await expect(
        page.getByRole('link', { name: 'Jumbo Rocks, Joshua Tree' }).first(),
    ).toBeVisible();
    const violations = await page.evaluate(
        () => (window as unknown as { cspViolations: string[] }).cspViolations,
    );
    expect(violations).toEqual([]);

    await page.reload();
    await expect(page.getByText('This is your own demo')).toBeVisible();

    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(
        page.getByRole('button', { name: 'Try the demo' }),
    ).toBeVisible();
});

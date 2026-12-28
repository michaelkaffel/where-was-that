import { expect, test } from '@playwright/test';
import { openAccountMenu } from './test-user';

// A demo, from the button to its places, through the real Turnstile with its
// public test keys, which pass everyone (DESIGN.md, Demo mode). The demo's
// friends aren't seeded here; the API's tests cover them.

test.beforeEach(async ({ page }) => {
    // Its own caller, to stay under the per-IP limit (see auth.spec.ts). Only
    // for our API: Cloudflare refuses the header on Turnstile's script.
    const octet = () => Math.floor(Math.random() * 250);
    const ip = `198.19.${octet()}.${octet()}`;
    for (const path of ['sign-in/demo', 'keep-demo']) {
        await page.route(`**/api/auth/${path}`, (route) =>
            route.continue({
                headers: {
                    ...route.request().headers(),
                    'cf-connecting-ip': ip,
                },
            }),
        );
    }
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
    await page.getByRole('button', { name: 'Try the demo' }).first().click();

    await expect(page.getByText('This is your own demo')).toBeVisible({
        timeout: 20_000,
    });
    await expect(
        page.getByRole('button', { name: 'Account menu for Demo Explorer' }),
    ).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Swimming Holes', exact: true }),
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

    await openAccountMenu(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(
        page.getByRole('button', { name: 'Try the demo' }).first(),
    ).toBeVisible();
});

// Email isn't delivered here; the API's tests open the link.
test('a visitor asks to keep a demo, and can carry on until the link', async ({
    page,
}) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Try the demo' }).first().click();
    await page
        .getByRole('link', { name: 'Create an account to keep this' })
        .click({ timeout: 20_000 });

    const unique = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const email = `keep-${unique}@example.com`;
    await page.getByLabel('Your name').fill('Demo Keeper');
    await page.getByLabel('Username').fill(`keep_${unique}`);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill('correct horse battery staple');
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(
        page.getByRole('heading', { name: 'Check your email' }),
    ).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    await page.getByRole('link', { name: 'Back to the demo' }).click();
    await expect(page.getByText('This is your own demo')).toBeVisible();

    await page.goto('/keep-demo?error=DEMO_LINK');
    await expect(page.getByRole('alert')).toContainText('already used');
});

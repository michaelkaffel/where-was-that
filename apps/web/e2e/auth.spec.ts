import { expect, test } from '@playwright/test';

// The auth pages against the real API and a local D1. Email isn't delivered
// here, so following the verification link is covered by the API's tests.

const PASSWORD = 'correct horse battery staple';

// Each test is its own caller, so the runs stay under the per-IP auth limit
// (10 a minute) that every local request would otherwise share from
// 127.0.0.1. Cloudflare sets this header itself in production, replacing any
// value a client sends; rate-limit.test.ts in apps/api tests the limits.
let caller = Math.floor(Math.random() * 200);

test.beforeEach(async ({ page }) => {
    caller = (caller + 1) % 250;
    await page.setExtraHTTPHeaders({
        'cf-connecting-ip': `198.18.${Math.floor(Math.random() * 250)}.${caller}`,
    });
});

/** An address no earlier run used, since the local database persists. */
const freshEmail = (prefix: string) =>
    `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

test('sign-up ends on check-your-email, and sign-in waits for verification', async ({
    page,
}) => {
    const email = freshEmail('e2e');
    const username = `e2e_${Date.now() % 1e9}`;

    await page.goto('/');
    await page
        .getByRole('link', { name: 'Create a free account' })
        .first()
        .click();
    await page.getByLabel('Your name').fill('Trail Tester');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();

    await expect(
        page.getByRole('heading', { name: 'Check your email' }),
    ).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();
    // The address isn't put in the URL.
    expect(page.url()).not.toContain(encodeURIComponent(email));

    // Signing in before verifying sends a fresh link instead.
    await page.goto('/sign-in');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(
        page.getByText('We’ve sent you a new link.', { exact: false }),
    ).toBeVisible();
});

test('a wrong password is explained', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByLabel('Email').fill(freshEmail('nobody'));
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in' }).click();
    await expect(page.getByRole('alert')).toHaveText(
        'That email and password don’t match an account.',
    );
});

test('forgot password answers the same for any address', async ({ page }) => {
    await page.goto('/sign-in');
    await page.getByRole('link', { name: 'Forgot password?' }).click();
    // Sign-in has an Email field too: wait for the new page before typing.
    await expect(
        page.getByRole('heading', { name: 'Forgot your password?' }),
    ).toBeVisible();
    await page.getByLabel('Email').fill(freshEmail('nobody'));
    await page.getByRole('button', { name: 'Send the link' }).click();
    await expect(page.getByRole('status')).toContainText(
        'If an account uses that email',
    );
});

test('settings asks a signed-out visitor to sign in first', async ({
    page,
}) => {
    await page.goto('/settings');
    await expect(
        page.getByRole('heading', { name: 'Welcome back' }),
    ).toBeVisible();
    expect(new URL(page.url()).searchParams.get('redirect')).toBe('/settings');
});

test('the auth pages break no part of the Content Security Policy', async ({
    page,
}) => {
    await page.addInitScript(() => {
        const seen: string[] = [];
        Object.assign(window, { cspViolations: seen });
        document.addEventListener('securitypolicyviolation', (event) => {
            seen.push(`${event.violatedDirective} ${event.blockedURI}`);
        });
    });
    for (const path of [
        '/sign-in',
        '/sign-up',
        '/forgot-password',
        '/reset-password?error=INVALID_TOKEN',
    ]) {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
    // The styles applied: the panel has the brand background.
    await page.goto('/sign-in');
    const panel = page.locator('aside');
    await expect(panel).toHaveCSS(
        'background-color',
        /rgb\((22, 50, 62|16, 38, 49)\)/,
    );
    const violations = await page.evaluate(
        () => (window as unknown as { cspViolations: string[] }).cspViolations,
    );
    expect(violations).toEqual([]);
});

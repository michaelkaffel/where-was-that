import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { parseEnv } from 'node:util';
import { expect, type Page } from '@playwright/test';

// A signed-in user for tests of the pages behind sign-in. Email isn't
// delivered here, so the test writes the link the email would have carried:
// a token signed with the local Worker's own secret. The real route checks
// it, so nothing in the Worker skips verification for tests.

const PASSWORD = 'correct horse battery staple';

/**
 * Hashing a password takes about a second of CPU, and the local Worker does
 * one at a time, so parallel sign-ups wait for each other.
 */
export const HASHING_TIMEOUT = 15_000;

const base64url = (value: object) =>
    Buffer.from(JSON.stringify(value)).toString('base64url');

/** Better Auth's verification link for `email`: an HS256 JWT. */
const verificationLink = async (email: string): Promise<string> => {
    const vars = await readFile(
        new URL('../.dev.vars', import.meta.url),
        'utf8',
    );
    const secret = parseEnv(vars).BETTER_AUTH_SECRET;
    if (secret === undefined) {
        throw new Error('No BETTER_AUTH_SECRET in apps/web/.dev.vars');
    }
    const now = Math.floor(Date.now() / 1000);
    const content = [
        base64url({ alg: 'HS256' }),
        base64url({ email, iat: now, exp: now + 600 }),
    ].join('.');
    const signature = createHmac('sha256', secret)
        .update(content)
        .digest('base64url');
    const query = new URLSearchParams({
        token: `${content}.${signature}`,
        callbackURL: '/verified',
    });
    return `/api/auth/verify-email?${query.toString()}`;
};

/**
 * Signs up a new user and opens their verification link, which signs them
 * in. Returns what they'd log in with.
 */
export const signUpAndVerify = async (page: Page) => {
    const unique = `${Date.now() % 1e9}_${Math.floor(Math.random() * 1e6)}`;
    const email = `signed-in-${unique}@example.com`;
    const username = `t_${unique}`;
    // Its own caller, to stay under the per-IP auth limit (see auth.spec.ts).
    const octet = () => Math.floor(Math.random() * 250);
    await page.setExtraHTTPHeaders({
        'cf-connecting-ip': `198.19.${octet()}.${octet()}`,
    });

    await page.goto('/sign-up');
    await page.getByLabel('Your name').fill('Trail Tester');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Password').fill(PASSWORD);
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(
        page.getByRole('heading', { name: 'Check your email' }),
    ).toBeVisible({ timeout: HASHING_TIMEOUT });

    await page.goto(await verificationLink(email));
    return { email, username, password: PASSWORD };
};

/** The header's account button, there for anyone signed in. */
export const accountMenu = (page: Page) =>
    page.getByRole('button', { name: /^Account menu for/ });

export const openAccountMenu = (page: Page) => accountMenu(page).click();

/** A new user, signed in and on the home page. */
export const signInAsNewUser = async (page: Page) => {
    const user = await signUpAndVerify(page);
    await expect(accountMenu(page)).toBeVisible();
    return user;
};

/** From the home page to the place form, by way of one category's places. */
export const startPlaceIn = async (page: Page, category: string) => {
    await page.getByRole('button', { name: 'All categories' }).click();
    await page.getByRole('button', { name: category, exact: true }).click();
    await page.getByRole('link', { name: 'Add a place' }).click();
    await expect(
        page.getByLabel('Category').locator('option:checked'),
    ).toHaveText(category);
};

/** Opens a place from its card, which the dashboard shows after saving it. */
export const openPlace = (page: Page, title: string) =>
    page
        .getByRole('region', { name: title, exact: true })
        .getByRole('link', { name: 'View place' })
        .click();

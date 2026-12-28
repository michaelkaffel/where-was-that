import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { openAccountMenu, signInAsNewUser } from './test-user';

// The database `vite preview` uses: production's id, in its local copy.
const LOCAL_DB = '8c3e6747-7eca-447d-aeca-6c9933e5f34f';

test('an admin, made by the command, changes a plan and deletes an account', async ({
    page: admin,
    browser,
}) => {
    // Two sign-ups to hash (see HASHING_TIMEOUT).
    test.slow();
    const other = await browser.newContext();
    const sam = await other.newPage();
    const { username } = await signInAsNewUser(admin);
    const { username: samName } = await signInAsNewUser(sam);

    await admin.goto('/admin');
    await expect(
        admin.getByRole('heading', { name: 'Page not found' }),
    ).toBeVisible();
    await promisify(execFile)('node', [
        'scripts/set-admin.ts',
        LOCAL_DB,
        '--local',
        username,
    ]);
    await admin.goto('/');
    await openAccountMenu(admin);
    await admin.getByRole('link', { name: 'Admin' }).click();

    await admin.getByLabel('Name, username or email').fill(samName);
    await admin.getByRole('button', { name: 'Search' }).click();
    const accounts = admin.getByRole('table', { name: 'Accounts' });
    const remove = accounts.getByRole('button', { name: /^Delete/ });
    await expect(remove).toHaveCount(1);
    await accounts.getByRole('button', { name: /^Make .* paid$/ }).click();
    await expect(
        accounts.getByRole('button', { name: /^Make .* free$/ }),
    ).toBeVisible();

    await remove.click();
    await admin.getByLabel(`Type “${samName}” to confirm`).fill(samName);
    await admin.getByRole('button', { name: 'Delete account' }).click();
    await expect(admin.getByText('No accounts match.')).toBeVisible();
    // Signed out everywhere, at once.
    await sam.reload();
    await expect(sam.getByRole('link', { name: 'Sign in' })).toBeVisible();
    await other.close();
});

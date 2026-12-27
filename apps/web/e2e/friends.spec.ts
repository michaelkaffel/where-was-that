import { expect, test } from '@playwright/test';
import { signInAsNewUser } from './test-user';

// Two people, each in a browser of their own.

test('two people become friends, then one blocks and unblocks the other', async ({
    page: sam,
    browser,
}) => {
    // Two sign-ups to hash (see HASHING_TIMEOUT).
    test.slow();
    const other = await browser.newContext();
    const alex = await other.newPage();
    const { username: samName } = await signInAsNewUser(sam);
    const { username: alexName } = await signInAsNewUser(alex);

    await sam.getByRole('link', { name: 'Friends' }).click();
    await sam.getByLabel('Add a friend').fill(alexName);
    await sam.getByRole('button', { name: 'Send request' }).click();
    await expect(sam.getByText(`Sent to ${alexName}.`)).toBeVisible();

    await alex.reload();
    await alex.getByRole('link', { name: 'Friends (1 request)' }).click();
    await expect(alex.getByText(`@${samName}`)).toBeVisible();
    await alex.getByRole('button', { name: /^Accept/ }).click();
    const friends = alex.getByRole('region', { name: 'Your friends' });
    await expect(friends).toContainText(`@${samName}`);

    await sam.reload();
    await expect(
        sam.getByRole('region', { name: 'Your friends' }),
    ).toContainText(`@${alexName}`);

    await alex.getByRole('button', { name: /^Block/ }).click();
    await alex.getByRole('button', { name: 'Block', exact: true }).click();
    await expect(friends).toContainText('No friends yet.');
    await sam.reload();
    await expect(sam.getByText('No friends yet.')).toBeVisible();

    await alex.getByRole('link', { name: 'Your account' }).click();
    const blocked = alex.getByRole('region', { name: 'Blocked people' });
    await expect(blocked).toContainText(`@${samName}`);
    await blocked.getByRole('button', { name: /^Unblock/ }).click();
    await expect(blocked).toContainText('You haven’t blocked anyone.');
    await other.close();
});

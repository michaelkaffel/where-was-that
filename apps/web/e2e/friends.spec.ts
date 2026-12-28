import { expect, test } from '@playwright/test';
import { signInAsNewUser, signUpAndVerify, openAccountMenu } from './test-user';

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

    await openAccountMenu(sam);
    await sam.getByRole('link', { name: 'Friends', exact: true }).click();
    await sam.getByLabel('Add a friend').fill(alexName);
    await sam.getByRole('button', { name: 'Send request' }).click();
    await expect(sam.getByText(`Sent to ${alexName}.`)).toBeVisible();

    await alex.reload();
    await alex.getByRole('link', { name: 'Notifications (1 unread)' }).click();
    await expect(
        alex.getByText('Trail Tester wants to be friends.'),
    ).toBeVisible();
    // Seen, so the bell clears.
    await expect(
        alex.getByRole('link', { name: 'Notifications', exact: true }),
    ).toBeVisible();
    await alex.getByRole('link', { name: 'Answer the request' }).click();
    await expect(alex.getByText(`@${samName}`)).toBeVisible();
    await alex.getByRole('button', { name: /^Accept/ }).click();
    const friends = alex.getByRole('region', { name: 'Your friends' });
    await expect(friends).toContainText(`@${samName}`);

    await sam.reload();
    await expect(
        sam.getByRole('region', { name: 'Your friends' }),
    ).toContainText(`@${alexName}`);
    await expect(
        sam.getByRole('link', { name: 'Notifications (1 unread)' }),
    ).toBeVisible();

    await alex.getByRole('button', { name: /^Block/ }).click();
    await alex.getByRole('button', { name: 'Block', exact: true }).click();
    await expect(friends).toContainText('No friends yet.');
    await sam.reload();
    await expect(sam.getByText('No friends yet.')).toBeVisible();

    await openAccountMenu(alex);
    await alex.getByRole('link', { name: 'Settings' }).click();
    const blocked = alex.getByRole('region', { name: 'Blocked people' });
    await expect(blocked).toContainText(`@${samName}`);
    await blocked.getByRole('button', { name: /^Unblock/ }).click();
    await expect(blocked).toContainText('You haven’t blocked anyone.');
    await other.close();
});

test('an invite link makes friends of someone who signs up through it', async ({
    page: sam,
    browser,
}) => {
    test.slow();
    const { username: samName } = await signInAsNewUser(sam);
    await openAccountMenu(sam);
    await sam.getByRole('link', { name: 'Friends', exact: true }).click();
    await sam.getByRole('button', { name: 'Make an invite link' }).click();
    const link = await sam.getByLabel('Your invite link').inputValue();

    const other = await browser.newContext();
    const alex = await other.newPage();
    // The token must never reach the server in an address.
    const token = new URL(link).hash.slice(1);
    const leaks: string[] = [];
    alex.on('request', (request) => {
        const { url, headers } = {
            url: request.url(),
            headers: JSON.stringify(request.headers()),
        };
        if (url.split('#')[0]?.includes(token) || headers.includes(token)) {
            leaks.push(url);
        }
    });
    await alex.goto(link);
    await expect(alex.getByText(`(@${samName})`)).toBeVisible();
    await expect(alex).toHaveURL('/invite');
    await expect(
        alex.getByRole('link', { name: 'Create an account' }),
    ).toBeVisible();

    // Signing up, and the emailed link, come back to the invite.
    await signUpAndVerify(alex);
    await alex.getByRole('button', { name: 'Become friends' }).click();
    await alex.getByRole('link', { name: 'See your friends' }).click();
    await expect(
        alex.getByRole('region', { name: 'Your friends' }),
    ).toContainText(`@${samName}`);
    expect(leaks).toEqual([]);

    // It's used up.
    await alex.goto('/');
    await alex.goto(link);
    await expect(
        alex.getByRole('heading', { name: 'This invite link doesn’t work' }),
    ).toBeVisible();
    await other.close();
});

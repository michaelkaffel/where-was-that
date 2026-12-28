import { expect, test } from '@playwright/test';
import { signInAsNewUser, signUpAndVerify } from './test-user';

test('the bell opens a dropdown on hover, and the page on a click', async ({
    page: sam,
    browser,
    hasTouch,
}) => {
    // On a phone the bell only goes to the page, as friends.spec.ts checks.
    // eslint-disable-next-line playwright/no-skipped-test -- one browser only
    test.skip(hasTouch, 'A touch screen has no hover');
    // Two sign-ups to hash (see HASHING_TIMEOUT).
    test.slow();
    const other = await browser.newContext();
    const alex = await other.newPage();
    const { username } = await signInAsNewUser(sam);
    await signUpAndVerify(alex);
    await alex.goto('/friends');
    await alex.getByLabel('Add a friend').fill(username);
    await alex.getByRole('button', { name: 'Send request' }).click();
    await expect(alex.getByText(`Sent to ${username}.`)).toBeVisible();
    await other.close();

    // Browsers fire securitypolicyviolation for anything the policy blocks.
    await sam.addInitScript(() => {
        const seen: string[] = [];
        Object.assign(window, { cspViolations: seen });
        document.addEventListener('securitypolicyviolation', (event) => {
            seen.push(`${event.violatedDirective} ${event.blockedURI}`);
        });
    });
    await sam.reload();
    const bell = sam.getByRole('link', { name: 'Notifications (1 unread)' });
    const dropdown = sam.getByRole('dialog', { name: 'Latest notifications' });

    await bell.hover();
    // The mouse can move into it.
    await dropdown.getByText('Trail Tester wants to be friends.').hover();
    // Seen for a moment, so the bell clears.
    const cleared = sam.getByRole('link', {
        name: 'Notifications',
        exact: true,
    });
    await expect(cleared).toBeVisible();
    await expect(dropdown).toBeVisible();
    await sam.keyboard.press('Escape');
    await expect(dropdown).toBeHidden();
    const violations = await sam.evaluate(
        () => (window as unknown as { cspViolations: string[] }).cspViolations,
    );
    expect(violations).toEqual([]);

    await cleared.click();
    await expect(
        sam.getByRole('heading', { level: 1, name: 'Notifications' }),
    ).toBeVisible();
    await expect(dropdown).toBeHidden();
});

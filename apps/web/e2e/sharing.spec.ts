import { newId } from '@wwt/shared';
import { expect, type Page, test } from '@playwright/test';
import { signInAsNewUser } from './test-user';

// Two people, each in a browser of their own. How they became friends is
// friends.spec.ts's to test, so here it's done through the API.

/** A request from the page itself, so it carries the session and origin. */
const api = <Answer>(page: Page, method: string, path: string, body?: object) =>
    page.evaluate(
        async ([method, path, body]) => {
            const res = await fetch(`/api${path}`, {
                method,
                headers: { 'content-type': 'application/json' },
                body: body === undefined ? undefined : JSON.stringify(body),
            });
            if (!res.ok) throw new Error(`${path}: ${res.status}`);
            return (await res.json()) as Answer;
        },
        [method, path, body] as const,
    );

test('a place shared with a friend shows for them until it isn’t', async ({
    page: sam,
    browser,
}) => {
    // Two sign-ups to hash (see HASHING_TIMEOUT).
    test.slow();
    const other = await browser.newContext();
    const alex = await other.newPage();
    await signInAsNewUser(sam);
    await signInAsNewUser(alex);
    const { token } = await api<{ token: string }>(sam, 'POST', '/invites');
    await api(alex, 'POST', '/invites/accept', { token });
    const { categories } = await api<{ categories: { id: string }[] }>(
        sam,
        'GET',
        '/categories',
    );
    const id = newId();
    const now = new Date().toISOString();
    await api(sam, 'POST', '/places', {
        id,
        categoryId: categories[0]?.id,
        title: 'Suttle Lake',
        description: 'Site 12.',
        lat: 44.42,
        lng: -121.8,
        visitedOn: '2026-07-04',
        capturedAt: now,
    });
    await api(sam, 'POST', `/places/${id}/notes`, {
        id: newId(),
        body: 'Osprey by the dock.',
        capturedAt: now,
    });

    await sam.goto(`/places/${id}`);
    const sharing = sam.getByRole('region', { name: 'Sharing' });
    await expect(sharing).toContainText('Only you can see this place.');
    await sharing.getByRole('button', { name: 'Share…' }).click();
    await sharing.getByRole('checkbox', { name: /^Trail Tester/ }).check();
    await sharing.getByLabel('Include my notes for Trail Tester').check();
    await sharing.getByRole('button', { name: 'Save sharing' }).click();
    await expect(sharing).toContainText(
        'Shared with Trail Tester (with notes).',
    );

    await alex.reload();
    await alex.getByRole('link', { name: 'Notifications (1 unread)' }).click();
    await alex.getByRole('link', { name: 'Suttle Lake' }).click();
    await expect(alex.getByRole('heading', { level: 1 })).toHaveText(
        'Suttle Lake',
    );
    await expect(alex.getByText('Osprey by the dock.')).toBeVisible();
    await expect(alex.getByRole('button', { name: 'Edit' })).toHaveCount(0);
    await alex.getByRole('button', { name: 'Favorite' }).click();
    await alex.getByRole('link', { name: 'Trail Tester' }).click();
    const list = alex.getByRole('list', { name: 'Places shared with you' });
    await expect(list).toContainText('Suttle Lake');
    await expect(list.getByRole('img', { name: 'Favorite' })).toBeVisible();

    await sharing.getByRole('button', { name: 'Change sharing…' }).click();
    await sharing.getByRole('checkbox', { name: /^Trail Tester/ }).uncheck();
    await sharing.getByRole('button', { name: 'Save sharing' }).click();
    await expect(sharing).toContainText('Only you can see this place.');
    await alex.reload();
    await expect(alex.getByText(/^Nothing yet/)).toBeVisible();
    await other.close();
});

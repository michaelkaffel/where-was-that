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
    // Not the activity feed's link, on the page being left.
    await alex
        .getByRole('list', { name: 'Notifications' })
        .getByRole('link', { name: 'Suttle Lake' })
        .click();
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

    // On both maps, and the pin's card leads to the friend's place.
    const pin = 'Suttle Lake (Campsites, shared by Trail Tester)';
    await expect(
        alex
            .getByRole('region', { name: 'Map of places shared with you' })
            .getByRole('button', { name: pin }),
    ).toBeVisible();
    await alex.getByRole('link', { name: 'Where Was That' }).click();
    const map = alex.getByRole('region', { name: 'Map of your places' });
    await expect(map.getByRole('button', { name: pin })).toBeVisible();
    await alex.getByRole('tab', { name: 'Activity' }).click();
    await expect(
        alex
            .getByRole('list', { name: 'Activity' })
            .getByText('Trail Tester shared Suttle Lake with you.'),
    ).toBeVisible();
    const whose = alex.getByRole('group', { name: 'Whose places' });
    await whose.getByRole('button', { name: 'Mine' }).click();
    await expect(map.getByRole('button', { name: pin })).toHaveCount(0);
    await whose.getByRole('button', { name: 'Shared' }).click();
    await map.getByRole('button', { name: pin }).click();
    await alex.getByRole('link', { name: 'View place' }).click();
    await expect(alex).toHaveURL(`/shared/${id}`);

    await alex.getByRole('button', { name: 'Save a copy…' }).click();
    await expect(alex.getByLabel('Save it in')).toHaveValue(/./);
    await alex.getByRole('button', { name: 'Save copy' }).click();
    const copy = alex.getByRole('link', { name: 'View your copy' });
    const copyPath = await copy.getAttribute('href');
    await alex.getByRole('link', { name: 'Trail Tester' }).click();

    await sharing.getByRole('button', { name: 'Change sharing…' }).click();
    await sharing.getByRole('checkbox', { name: /^Trail Tester/ }).uncheck();
    await sharing.getByRole('button', { name: 'Save sharing' }).click();
    await expect(sharing).toContainText('Only you can see this place.');
    await alex.reload();
    await expect(alex.getByText(/^Nothing yet/)).toBeVisible();
    // Shared again, and this time Alex is the one to end it.
    await sharing.getByRole('button', { name: 'Share…' }).click();
    await sharing.getByRole('checkbox', { name: /^Trail Tester/ }).check();
    await sharing.getByRole('button', { name: 'Save sharing' }).click();
    await expect(sharing).toContainText('Shared with Trail Tester.');
    await alex.goto(`/shared/${id}`);
    await alex
        .getByRole('button', { name: 'Remove from Shared with me…' })
        .click();
    await alex.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(alex.getByText(/^Nothing yet/)).toBeVisible();
    await sam.reload();
    await expect(sharing).toContainText('Only you can see this place.');

    // The copy is Alex's to keep, without Sam's notes.
    await alex.goto(copyPath ?? '');
    await expect(alex.getByRole('heading', { level: 1 })).toHaveText(
        'Suttle Lake',
    );
    await expect(
        alex.getByRole('button', { name: 'Edit', exact: true }),
    ).toBeVisible();
    await expect(alex.getByText('Osprey by the dock.')).toHaveCount(0);
    await other.close();
});

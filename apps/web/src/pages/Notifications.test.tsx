import { newId, type Notification } from '@wwt/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderAt, type Replies, signedInUser, stubApi } from '../test/harness';

// The bell and the notifications page, against a stubbed API.

const notification = (
    displayName: string,
    type: 'friend_request' | 'friend_accepted',
    readAt: string | null = null,
): Notification => ({
    id: newId(),
    type,
    actor: { id: newId(), username: 'someone', displayName, avatarKey: null },
    readAt,
    createdAt: '2026-12-26T12:00:00.000Z',
});

const page = (
    items: Notification[],
    unreadCount: number,
    nextCursor: string | null = null,
) => ({ body: { items, unreadCount, nextCursor } });

const open = (replies: Replies, path = '/notifications') => {
    const calls = stubApi(replies, signedInUser);
    renderAt(path);
    return () =>
        calls
            .filter(({ path: to }) => to === '/api/notifications/read')
            .map(({ body }) => body);
};
const rows = async () =>
    within(
        await screen.findByRole('list', { name: 'Notifications' }),
    ).getAllByRole('listitem');

describe('notifications', () => {
    it('are marked read once shown, and the bell clears', async () => {
        const fresh = notification('Alex Rivers', 'friend_request');
        const old = notification(
            'Kit',
            'friend_accepted',
            '2026-12-26T12:30:00.000Z',
        );
        let unread = 1;
        const read = open({
            '/api/notifications': () => page([fresh, old], unread),
            '/api/notifications/read': () => {
                unread = 0;
                return { status: 204 };
            },
        });
        const [first, second] = await rows();
        expect(first?.textContent).toMatch(
            /Alex Rivers wants to be friends.*New$/,
        );
        expect(second?.textContent).toMatch(/You and Kit are friends now/);
        expect(second?.textContent).not.toMatch(/New$/);
        await waitFor(() =>
            expect(
                screen.getByRole('link', { name: 'Notifications' }),
            ).toBeTruthy(),
        );
        // Only what was unread, once, and it still shows as new.
        expect(read()).toEqual([{ ids: [fresh.id] }]);
        expect((await rows())[0]?.textContent).toMatch(/New$/);
        expect(
            within(first as HTMLElement)
                .getByRole('link')
                .getAttribute('href'),
        ).toBe('/friends');
    });

    it('load older ones when asked', async () => {
        const at = '2026-12-26T12:30:00.000Z';
        const pages = [
            page([notification('Alex', 'friend_accepted', at)], 0, newId()),
            page([notification('Kit', 'friend_accepted', at)], 0),
        ];
        let loads = 0;
        open({
            // The first is the bell's.
            '/api/notifications': () =>
                pages[Math.max(0, loads++ - 1)] ?? page([], 0),
        });
        expect(await rows()).toHaveLength(1);
        await userEvent.click(
            screen.getByRole('button', { name: 'Show older' }),
        );
        await waitFor(async () => expect(await rows()).toHaveLength(2));
        expect(screen.queryByRole('button', { name: 'Show older' })).toBeNull();
    });

    it('say so when there are none', async () => {
        const read = open({});
        expect(await screen.findByText(/^Nothing yet/)).toBeTruthy();
        expect(read()).toEqual([]);
    });

    it('offer a retry when they can’t load', async () => {
        let down = true;
        open({
            '/api/notifications': () =>
                down
                    ? {
                          status: 400,
                          body: {
                              error: { code: 'invalid_request', message: '' },
                          },
                      }
                    : page([], 0),
        });
        expect((await screen.findByRole('alert')).textContent).toBe(
            'Couldn’t load your notifications.',
        );
        down = false;
        await userEvent.click(
            screen.getByRole('button', { name: 'Try again' }),
        );
        expect(await screen.findByText(/^Nothing yet/)).toBeTruthy();
    });

    it.each(['/', '/friends'])(
        'are counted on the bell at %s',
        async (path) => {
            open({ '/api/notifications': page([], 120) }, path);
            const bell = await screen.findByRole('link', {
                name: 'Notifications (120 unread)',
            });
            expect(bell.textContent).toBe('99+');
        },
    );

    describe('in the bell’s dropdown', () => {
        const openWith = (count: number) => {
            const items = Array.from({ length: count }, (_, i) =>
                notification(`Friend ${i + 1}`, 'friend_request'),
            );
            const read = open(
                {
                    '/api/notifications': page(items, count),
                    '/api/notifications/read': { status: 204 },
                },
                '/friends',
            );
            return { items, read };
        };
        const bell = () =>
            screen.findByRole('link', { name: /^Notifications/ });

        it('show the latest on hover, read once they’ve been in view', async () => {
            const { items, read } = openWith(7);
            await userEvent.hover(await bell());
            const list = await screen.findByRole('list', { name: 'Latest' });
            expect(within(list).getAllByRole('listitem')).toHaveLength(5);
            expect(read()).toEqual([]);
            await waitFor(
                () =>
                    expect(read()).toEqual([
                        { ids: items.slice(0, 5).map(({ id }) => id) },
                    ]),
                { timeout: 3000 },
            );
        });

        it('stay unread when the mouse only passes over', async () => {
            const { read } = openWith(1);
            await userEvent.hover(await bell());
            await screen.findByRole('list', { name: 'Latest' });
            await userEvent.unhover(await bell());
            await waitFor(() =>
                expect(screen.queryByRole('dialog')).toBeNull(),
            );
            await new Promise((resolve) => setTimeout(resolve, 1100));
            expect(read()).toEqual([]);
        });

        it('open from the keyboard, and Escape returns to the button', async () => {
            openWith(1);
            (await bell()).focus();
            await userEvent.tab();
            const button = screen.getByRole('button', {
                name: 'Show the latest notifications',
            });
            expect(document.activeElement).toBe(button);
            await userEvent.keyboard('{Enter}');
            const dialog = await screen.findByRole('dialog', {
                name: 'Latest notifications',
            });
            await waitFor(() =>
                expect(dialog.contains(document.activeElement)).toBe(true),
            );
            await userEvent.keyboard('{Escape}');
            await waitFor(() =>
                expect(screen.queryByRole('dialog')).toBeNull(),
            );
            await waitFor(() => expect(document.activeElement).toBe(button));
        });
    });
});

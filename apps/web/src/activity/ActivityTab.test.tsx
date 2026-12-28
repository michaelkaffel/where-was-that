import { type ActivityEvent, newId, type UserSummary } from '@wwt/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, type Replies, signedInUser, stubApi } from '../test/harness';

// The home page's activity feed, against a stubbed API. Who sees what is
// tested in apps/api.

// jsdom has no WebGL.
vi.mock('../map/MapCanvas', () => ({ default: () => null }));

const me: UserSummary = {
    id: signedInUser.id,
    username: signedInUser.username,
    displayName: signedInUser.name,
    avatarKey: null,
};
const alex: UserSummary = {
    id: newId(),
    username: 'alex_r',
    displayName: 'Alex',
    avatarKey: null,
};
const createdAt = '2026-12-26T12:00:00.000Z';
const lake = { id: newId(), title: 'Blue Lake' };
const base = () => ({ id: newId(), createdAt });

const page = (items: ActivityEvent[], nextCursor: string | null = null) => ({
    body: { items, nextCursor },
});
const open = (replies: Replies, path = '/?tab=activity') => {
    stubApi(replies, signedInUser);
    return renderAt(path);
};
const rows = async () =>
    within(await screen.findByRole('list', { name: 'Activity' })).getAllByRole(
        'listitem',
    );

describe('the activity feed', () => {
    it('says who did what, with a link to the place', async () => {
        open({
            '/api/activity': page([
                { ...base(), type: 'place_shared', actor: alex, place: lake },
                { ...base(), type: 'place_shared', actor: me, place: lake },
                { ...base(), type: 'place_added', actor: me, place: lake },
                { ...base(), type: 'friend_accepted', actor: alex, friend: me },
                { ...base(), type: 'friend_accepted', actor: me, friend: alex },
            ]),
        });
        const items = await rows();
        for (const [index, words] of [
            'Alex shared Blue Lake with you.',
            'You shared Blue Lake.',
            'You added Blue Lake.',
            'You and Alex became friends.',
            'You and Alex became friends.',
        ].entries()) {
            expect(items[index]?.textContent).toContain(words);
        }
        const link = (index: number) =>
            within(items[index] as HTMLElement)
                .getByRole('link')
                .getAttribute('href');
        expect(link(0)).toBe(`/shared/${lake.id}`);
        expect(link(1)).toBe(`/places/${lake.id}`);
    });

    it('keeps the filter in the address', async () => {
        const router = open({}, '/?tab=activity&show=mine');
        const group = await screen.findByRole('group', {
            name: 'Whose activity',
        });
        await userEvent.click(
            within(group).getByRole('button', { name: 'Friends' }),
        );
        expect(router.state.location.search).toBe(
            '?tab=activity&show=mine&activity=friends',
        );
        expect(
            await screen.findByText(/^Nothing yet. Places friends share/),
        ).toBeTruthy();
    });

    it('loads older ones when asked', async () => {
        const pages = [
            page(
                [{ ...base(), type: 'place_added', actor: me, place: lake }],
                newId(),
            ),
            page([{ ...base(), type: 'place_shared', actor: me, place: lake }]),
        ];
        open({ '/api/activity': () => pages.shift() ?? page([]) });
        expect(await rows()).toHaveLength(1);
        await userEvent.click(
            screen.getByRole('button', { name: 'Show older' }),
        );
        await screen.findByText(/You shared/);
        expect(await rows()).toHaveLength(2);
        expect(screen.queryByRole('button', { name: 'Show older' })).toBeNull();
    });

    it('offers a retry when it can’t load', async () => {
        let fails = true;
        open({
            '/api/activity': () =>
                fails
                    ? {
                          status: 400,
                          body: { error: { code: 'x', message: 'x' } },
                      }
                    : page([
                          {
                              ...base(),
                              type: 'place_added',
                              actor: me,
                              place: lake,
                          },
                      ]),
        });
        await screen.findByText('Couldn’t load your activity.');
        fails = false;
        await userEvent.click(
            screen.getByRole('button', { name: 'Try again' }),
        );
        expect(await rows()).toHaveLength(1);
    });
});

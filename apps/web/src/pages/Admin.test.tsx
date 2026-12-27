import { type AdminUser, newId } from '@wwt/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderAt, type Replies, signedInUser, stubApi } from '../test/harness';

// The admin panel, against a stubbed API. Who gets in is tested in apps/api.

const user = (fields: Partial<AdminUser> = {}): AdminUser => ({
    id: newId(),
    username: 'alex_r',
    displayName: 'Alex Rivers',
    email: 'alex@example.com',
    emailVerified: true,
    plan: 'free',
    isAdmin: false,
    placeCount: 1,
    createdAt: '2026-12-26T12:00:00.000Z',
    ...fields,
});

const page = (items: AdminUser[]) => ({ body: { items, nextCursor: null } });
const open = (replies: Replies, path = '/admin') => {
    const calls = stubApi(replies, { ...signedInUser, isAdmin: true });
    return { calls, router: renderAt(path) };
};
const click = async (name: string) =>
    userEvent.click(await screen.findByRole('button', { name }));

describe('the admin panel', () => {
    it('is no page at all to anyone else', async () => {
        const calls = stubApi({}, signedInUser);
        renderAt('/admin');
        expect(
            await screen.findByRole('heading', { name: 'Page not found' }),
        ).toBeTruthy();
        expect(calls.map(({ path }) => path)).not.toContain('/api/admin/users');
    });

    it('lists accounts, and keeps the search in the address', async () => {
        const { router } = open({
            '/api/admin/users': page([
                user({ emailVerified: false }),
                user({ displayName: 'Boss', isAdmin: true, placeCount: 3 }),
            ]),
        });
        const [, alex, boss] = within(
            await screen.findByRole('table', { name: 'Accounts' }),
        ).getAllByRole('row');
        const cells = (row?: HTMLElement) =>
            within(row as HTMLElement)
                .getAllByRole('cell')
                .slice(0, 5)
                .map(({ textContent }) => textContent);
        expect(cells(alex)).toEqual([
            'Alex Rivers@alex_r',
            'alex@example.comNot confirmed',
            'Plan: Free',
            'Places: 1',
            expect.stringMatching(/^Joined: Dec/),
        ]);
        expect(cells(boss)[0]).toBe('Boss (admin)@alex_r');
        expect(
            screen.queryByRole('button', { name: 'Delete Boss…' }),
        ).toBeNull();
        await userEvent.type(
            screen.getByLabelText('Name, username or email'),
            ' alex ',
        );
        await click('Search');
        expect(router.state.location.search).toBe('?q=alex');
    });

    it('changes a plan', async () => {
        const alex = user();
        let plan: AdminUser['plan'] = 'free';
        const { calls } = open({
            '/api/admin/users': () => page([{ ...alex, plan }]),
            [`/api/admin/users/${alex.id}/plan`]: () => {
                plan = 'paid';
                return { status: 204 };
            },
        });
        await click('Make Alex Rivers paid');
        expect(
            await screen.findByRole('button', {
                name: 'Make Alex Rivers free',
            }),
        ).toBeTruthy();
        expect(calls.find(({ method }) => method === 'PUT')?.body).toEqual({
            plan: 'paid',
        });
    });

    it('emails a password reset once confirmed', async () => {
        const alex = user();
        const path = `/api/admin/users/${alex.id}/password-reset`;
        const { calls } = open({
            '/api/admin/users': page([alex]),
            [path]: { status: 204 },
        });
        const sent = () => calls.filter((call) => call.path === path).length;
        await click('Reset password for Alex Rivers…');
        expect(sent()).toBe(0);
        await click('Send reset link');
        expect(
            await screen.findByText(/^Sent to alex@example\.com/),
        ).toBeTruthy();
        expect(sent()).toBe(1);
        await click('Done');
        expect(screen.queryByText(/^Sent to/)).toBeNull();
    });

    it('deletes an account once its username is typed', async () => {
        const alex = user();
        let gone = false;
        open({
            '/api/admin/users': () => page(gone ? [] : [alex]),
            [`/api/admin/users/${alex.id}`]: () => {
                gone = true;
                return { status: 204 };
            },
        });
        await click('Delete Alex Rivers…');
        const confirm = screen.getByRole('button', { name: 'Delete account' });
        expect(confirm).toHaveProperty('disabled', true);
        await userEvent.type(
            screen.getByLabelText('Type “alex_r” to confirm'),
            '@Alex_R',
        );
        await userEvent.click(confirm);
        expect(await screen.findByText('No accounts match.')).toBeTruthy();
    });

    it('sends the admin to sign in again when it’s been a while', async () => {
        const alex = user();
        let signedIn = true;
        const { router } = open(
            {
                '/api/admin/users': page([alex]),
                [`/api/admin/users/${alex.id}`]: {
                    status: 403,
                    body: {
                        error: { code: 'recent_sign_in_needed', message: 'x' },
                    },
                },
                '/api/auth/sign-out': () => {
                    signedIn = false;
                    return { body: { success: true } };
                },
                '/api/auth/get-session': () => ({
                    body: signedIn
                        ? {
                              session: {},
                              user: { ...signedInUser, isAdmin: true },
                          }
                        : null,
                }),
            },
            '/admin?q=alex',
        );
        await click('Delete Alex Rivers…');
        await userEvent.type(
            screen.getByLabelText('Type “alex_r” to confirm'),
            'alex_r',
        );
        await click('Delete account');
        await click('Sign in again');
        expect(await screen.findByLabelText('Password')).toBeTruthy();
        expect(router.state.location.search).toBe(
            `?redirect=${encodeURIComponent('/admin?q=alex')}`,
        );
    });
});

import { type Category, newId } from '@wwt/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import {
    defaultCategories,
    renderAt,
    type Replies,
    signedInUser,
    stubApi,
} from '../test/harness';

// The category links on the home page and the category page, against a stubbed
// API. The API's own rules are tested in apps/api.

const lakes: Category = {
    id: newId(),
    name: 'Lakes',
    color: 'aqua',
    isDefault: false,
    sortOrder: 3,
    createdAt: '2026-12-22T12:00:00.000Z',
};
const [campsites] = defaultCategories as [Category, ...Category[]];
const LAKES_PATH = `/categories/${lakes.id}`;

const refusal = (status: number, code: string) => ({
    status,
    body: { error: { code, message: 'Refused' } },
});

/** Signed in, with the defaults and Lakes. */
const open = (path: string, replies: Replies = {}) => {
    const calls = stubApi(
        {
            '/api/categories': {
                body: { categories: [...defaultCategories, lakes] },
            },
            ...replies,
        },
        signedInUser,
    );
    return { calls, router: renderAt(path) };
};

const button = (name: string | RegExp) => screen.findByRole('button', { name });
const heading = (name: string) =>
    screen.findByRole('heading', { level: 1, name });
const alertText = async () => (await screen.findByRole('alert')).textContent;

const linkNames = async () => {
    const list = await screen.findByRole('list');
    return within(list)
        .getAllByRole('link')
        .map((link) => link.textContent);
};

describe('the category links', () => {
    it('lead to each category page', async () => {
        const { router } = open('/');
        expect(await linkNames()).toEqual([
            'Campsites',
            'Hikes',
            'Overlooks',
            'Lakes',
        ]);
        await userEvent.click(screen.getByRole('link', { name: 'Lakes' }));
        expect(await heading('Lakes')).toBeTruthy();
        expect(router.state.location.pathname).toBe(LAKES_PATH);
        expect(document.title).toBe('Lakes · Where Was That');
    });

    it("aren't loaded for a signed-out visitor", async () => {
        const calls = stubApi();
        renderAt('/');
        await screen.findByRole('link', { name: 'Sign in' });
        expect(calls.map((call) => call.path)).not.toContain('/api/categories');
    });

    it('add a category, trimmed, after the others', async () => {
        const caves = { ...lakes, id: newId(), name: 'Caves', sortOrder: 4 };
        const { calls } = open('/', {
            '/api/categories': (_body, method) =>
                method === 'POST'
                    ? { status: 201, body: caves }
                    : { body: { categories: [...defaultCategories, lakes] } },
        });
        await userEvent.click(await button('New category'));
        await userEvent.type(
            screen.getByLabelText('New category'),
            ' Caves {Enter}',
        );
        expect(await screen.findByRole('link', { name: 'Caves' })).toBeTruthy();
        expect((await linkNames()).at(-1)).toBe('Caves');
        expect(screen.queryByLabelText('New category')).toBeNull();
        expect(calls.find((call) => call.method === 'POST')?.body).toEqual({
            name: 'Caves',
            color: 'yellow',
        });
    });

    it.each([
        ['plan_limit', 403, /free plan includes 3 categories/],
        ['category_name_taken', 409, /already have a category/],
    ])('explain a refusal: %s', async (code, status, message) => {
        open('/', {
            '/api/categories': (_body, method) =>
                method === 'POST'
                    ? refusal(status, code)
                    : { body: { categories: defaultCategories } },
        });
        await userEvent.click(await button('New category'));
        const field = screen.getByLabelText<HTMLInputElement>('New category');
        await userEvent.type(field, 'Caves{Enter}');
        expect(await alertText()).toMatch(message);
        // What was typed is kept, to correct.
        expect(field.value).toBe('Caves');
    });

    it('check the name before sending', async () => {
        const { calls } = open('/');
        await userEvent.click(await button('New category'));
        await userEvent.type(
            screen.getByLabelText('New category'),
            '   {Enter}',
        );
        expect(screen.getByText('Use 1 to 40 characters.')).toBeTruthy();
        expect(calls.some((call) => call.method === 'POST')).toBe(false);
    });

    it("offer a retry when they can't be loaded", async () => {
        let down = true;
        const { calls } = open('/', {
            '/api/categories': () =>
                down
                    ? refusal(400, 'invalid_request')
                    : { body: { categories: defaultCategories } },
        });
        expect(await alertText()).toBe('Couldn’t load your categories.');
        // A refusal is asked once, not over and over.
        expect(
            calls.filter((call) => call.path === '/api/categories'),
        ).toHaveLength(1);
        down = false;
        await userEvent.click(await button('Try again'));
        expect(await linkNames()).toHaveLength(3);
    });

    it('sign the page out when the session has ended', async () => {
        let user: typeof signedInUser | null = signedInUser;
        open('/', {
            '/api/auth/get-session': () => ({
                body: user === null ? null : { session: {}, user },
            }),
            '/api/categories': () => {
                user = null;
                return refusal(401, 'unauthorized');
            },
        });
        expect(
            await screen.findByRole('link', { name: 'Sign in' }),
        ).toBeTruthy();
    });

    it("never show one user's categories to the next", async () => {
        let user: typeof signedInUser | null = signedInUser;
        open('/', {
            '/api/auth/get-session': () => ({
                body: user === null ? null : { session: {}, user },
            }),
            '/api/auth/sign-out': () => {
                user = null;
                return {};
            },
            '/api/auth/sign-in/email': () => {
                user = { ...signedInUser, id: newId(), name: 'Alex' };
                return {};
            },
            '/api/categories': () => ({
                body: {
                    categories:
                        user?.name === 'Alex'
                            ? defaultCategories
                            : [...defaultCategories, lakes],
                },
            }),
        });
        expect(await linkNames()).toContain('Lakes');
        await userEvent.click(await button(/^Account menu/));
        await userEvent.click(await button('Sign out'));
        await userEvent.click(
            await screen.findByRole('link', { name: 'Sign in' }),
        );
        await userEvent.type(screen.getByLabelText('Email'), 'a@example.com');
        await userEvent.type(
            screen.getByLabelText('Password'),
            'a long password{Enter}',
        );
        await button('Account menu for Alex');
        expect(screen.queryByRole('link', { name: 'Lakes' })).toBeNull();
        expect(await linkNames()).toHaveLength(3);
    });
});

describe('the category page', () => {
    it('sends a signed-out visitor to sign in, and back here after', async () => {
        stubApi();
        const router = renderAt(LAKES_PATH);
        await vi.waitFor(() =>
            expect(router.state.location.pathname).toBe('/sign-in'),
        );
        expect(router.state.location.search).toBe(
            `?redirect=${encodeURIComponent(LAKES_PATH)}`,
        );
    });

    it('says when there is no such category', async () => {
        open(`/categories/${newId()}`);
        expect(await heading('Category not found')).toBeTruthy();
    });

    it('renames the category, here and on the home page', async () => {
        const { calls } = open(LAKES_PATH, {
            [`/api${LAKES_PATH}`]: { body: { ...lakes, name: 'Tarns' } },
        });
        await userEvent.click(await button('Edit'));
        const field = screen.getByLabelText<HTMLInputElement>('Category name');
        expect(field.value).toBe('Lakes');
        await userEvent.clear(field);
        await userEvent.type(field, 'Tarns{Enter}');
        expect(await heading('Tarns')).toBeTruthy();
        expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
            name: 'Tarns',
            color: 'aqua',
        });
        await userEvent.click(
            screen.getByRole('link', { name: 'Where Was That' }),
        );
        expect(await linkNames()).toContain('Tarns');
    });

    it('changes the color', async () => {
        const { calls } = open(LAKES_PATH, {
            [`/api${LAKES_PATH}`]: { body: { ...lakes, color: 'pink' } },
        });
        await userEvent.click(await button('Edit'));
        const current = screen.getByRole<HTMLInputElement>('radio', {
            name: 'Aqua',
        });
        expect(current.checked).toBe(true);
        await userEvent.click(screen.getByRole('radio', { name: 'Pink' }));
        await userEvent.click(await button('Save category'));
        expect(await button('Edit')).toBeTruthy();
        expect(calls.find((call) => call.method === 'PATCH')?.body).toEqual({
            name: 'Lakes',
            color: 'pink',
        });
    });

    it('deletes the category after confirming, and goes home', async () => {
        const { calls, router } = open(LAKES_PATH, {
            [`/api${LAKES_PATH}`]: { status: 204 },
        });
        await userEvent.click(await button('Delete…'));
        expect(calls.some((call) => call.method === 'DELETE')).toBe(false);
        await userEvent.click(await button('Delete category'));
        await vi.waitFor(() =>
            expect(router.state.location.pathname).toBe('/'),
        );
        expect(await linkNames()).not.toContain('Lakes');
    });

    it('explains why a category with places stays', async () => {
        open(LAKES_PATH, {
            [`/api${LAKES_PATH}`]: refusal(409, 'category_not_empty'),
        });
        await userEvent.click(await button('Delete…'));
        await userEvent.click(await button('Delete category'));
        expect(await alertText()).toMatch(/still has places/);
        expect(await heading('Lakes')).toBeTruthy();
    });

    it('offers no delete for a default category', async () => {
        open(`/categories/${campsites.id}`);
        expect(await button('Edit')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Delete…' })).toBeNull();
    });
});

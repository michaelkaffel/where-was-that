import {
    type Category,
    CATEGORY_COLORS,
    DEFAULT_CATEGORY_NAMES,
    newId,
} from '@wwt/shared';
import { render } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { vi } from 'vitest';
import QueryProvider from '../api/QueryProvider';
import SessionProvider from '../auth/SessionProvider';
import { routes } from '../routes';

// Renders the app's real routes at a path, with fetch answered per endpoint.

type Reply = { status?: number; body?: unknown };
export type Replies = Record<
    string,
    Reply | ((body: unknown, method: string) => Reply)
>;

export type Call = { path: string; method: string; body: unknown };

/** The three every account starts with, as the API lists them. */
export const defaultCategories: Category[] = DEFAULT_CATEGORY_NAMES.map(
    (name, sortOrder) => ({
        id: newId(),
        name,
        color: CATEGORY_COLORS[sortOrder] ?? 'orange',
        isDefault: true,
        sortOrder,
        createdAt: '2026-12-22T12:00:00.000Z',
    }),
);

/**
 * Stubs fetch: `replies` maps an API path (such as `/api/auth/sign-in/email`)
 * to its answer. get-session answers `user` (signed out by default).
 */
export const stubApi = (
    replies: Replies = {},
    user: Record<string, unknown> | null = null,
) => {
    const calls: Call[] = [];
    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = input instanceof Request ? input.url : input.toString();
        const path = new URL(url, 'http://localhost').pathname;
        const body: unknown =
            typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
        const method = init?.method ?? 'GET';
        calls.push({ path, method, body });
        const defaults: Replies = {
            '/api/health': { body: { status: 'ok' } },
            '/api/places': { body: { places: [] } },
            '/api/categories': { body: { categories: defaultCategories } },
            '/api/friends': { body: { friends: [] } },
            '/api/friends/requests': { body: { incoming: [], outgoing: [] } },
            '/api/notifications': {
                body: { items: [], nextCursor: null, unreadCount: 0 },
            },
            '/api/shared': { body: { places: [] } },
            '/api/activity': { body: { items: [], nextCursor: null } },
            '/api/blocks': { body: { blocked: [] } },
            '/api/auth/get-session': {
                body: user === null ? null : { session: {}, user },
            },
        };
        const entry =
            replies[path] ??
            defaults[path] ??
            // Any place of the user's is private unless a test says otherwise.
            (/^\/api\/places\/[^/]+\/shares$/.test(path)
                ? { body: { shares: [] } }
                : undefined);
        if (entry === undefined) {
            return Promise.reject(new Error(`No reply for ${path}`));
        }
        const reply = typeof entry === 'function' ? entry(body, method) : entry;
        return Promise.resolve(
            reply.status === 204
                ? new Response(null, { status: 204 })
                : Response.json(reply.body ?? {}, {
                      status: reply.status ?? 200,
                  }),
        );
    });
    vi.stubGlobal('fetch', fetchMock);
    return calls;
};

export const renderAt = (path: string, state?: unknown) => {
    const router = createMemoryRouter(routes, {
        initialEntries: [
            {
                pathname: path.split('?')[0],
                search: path.includes('?') ? `?${path.split('?')[1]}` : '',
                state,
            },
        ],
    });
    render(
        <SessionProvider>
            <QueryProvider>
                <RouterProvider router={router} />
            </QueryProvider>
        </SessionProvider>,
    );
    return router;
};

export const signedInUser = {
    id: '01a29740-b115-7137-b3e5-37722d6982c3',
    name: 'Sam Walker',
    email: 'sam@example.com',
    username: 'sam_walker',
    avatarKey: null,
};

import { render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { vi } from 'vitest';
import SessionProvider from '../auth/SessionProvider';
import { routes } from '../routes';

// Renders the app's real routes at a path, with fetch answered per endpoint.

type Reply = { status?: number; body?: unknown };
export type Replies = Record<string, Reply | ((body: unknown) => Reply)>;

export type Call = { path: string; body: unknown };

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
        calls.push({ path, body });
        const defaults: Replies = {
            '/api/health': { body: { status: 'ok' } },
            '/api/auth/get-session': {
                body: user === null ? null : { session: {}, user },
            },
        };
        const entry = replies[path] ?? defaults[path];
        if (entry === undefined) {
            return Promise.reject(new Error(`No reply for ${path}`));
        }
        const reply = typeof entry === 'function' ? entry(body) : entry;
        return Promise.resolve(
            Response.json(reply.body ?? {}, { status: reply.status ?? 200 }),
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
            <RouterProvider router={router} />
        </SessionProvider>,
    );
    return router;
};

export const signedInUser = {
    id: '01a29740-b115-7137-b3e5-37722d6982c3',
    name: 'Sam Walker',
    email: 'sam@example.com',
    username: 'sam_walker',
};

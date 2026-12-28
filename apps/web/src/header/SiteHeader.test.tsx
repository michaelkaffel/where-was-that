import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { renderAt, signedInUser, stubApi } from '../test/harness';

// jsdom has no WebGL.
vi.mock('../map/MapCanvas', () => ({ default: () => null }));

const openMenu = async () => {
    await userEvent.click(
        await screen.findByRole('button', {
            name: 'Account menu for Sam Walker',
        }),
    );
    return within(await screen.findByRole('dialog', { name: 'Account menu' }));
};
const linkNames = (menu: Awaited<ReturnType<typeof openMenu>>) =>
    menu.getAllByRole('link').map((link) => link.textContent);

describe('the account menu', () => {
    it('says who is signed in and leads to their pages', async () => {
        stubApi({}, signedInUser);
        const router = renderAt('/settings');
        const menu = await openMenu();
        expect(menu.getByText('@sam_walker')).toBeTruthy();
        expect(linkNames(menu)).toEqual([
            'Home',
            'Friends',
            'Shared with me',
            'Settings',
        ]);
        expect(
            menu
                .getByRole('link', { name: 'Settings' })
                .getAttribute('aria-current'),
        ).toBe('page');

        await userEvent.click(menu.getByRole('link', { name: 'Friends' }));
        expect(router.state.location.pathname).toBe('/friends');
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('has the admin page for admins, and keeping a demo in one', async () => {
        stubApi({}, { ...signedInUser, isAdmin: true, isDemo: true });
        renderAt('/');
        expect(linkNames(await openMenu())).toEqual([
            'Home',
            'Friends',
            'Shared with me',
            'Settings',
            'Admin',
            'Keep this demo',
        ]);
    });

    it('signs out from any page, to the home page', async () => {
        let user: typeof signedInUser | null = signedInUser;
        const calls = stubApi({
            '/api/auth/get-session': () => ({
                body: user === null ? null : { session: {}, user },
            }),
            '/api/auth/sign-out': () => {
                user = null;
                return { body: { success: true } };
            },
        });
        const router = renderAt('/friends');
        const menu = await openMenu();
        await userEvent.click(menu.getByRole('button', { name: 'Sign out' }));
        expect(
            await screen.findByRole('link', { name: 'Sign in' }),
        ).toBeTruthy();
        expect(router.state.location.pathname).toBe('/');
        expect(calls.map(({ path }) => path)).toContain('/api/auth/sign-out');
    });

    it('says when signing out failed, and stays', async () => {
        stubApi({ '/api/auth/sign-out': { status: 500 } }, signedInUser);
        const router = renderAt('/friends');
        const menu = await openMenu();
        await userEvent.click(menu.getByRole('button', { name: 'Sign out' }));
        expect((await menu.findByRole('alert')).textContent).toMatch(
            /Couldn’t sign you out/,
        );
        expect(router.state.location.pathname).toBe('/friends');
    });
});

describe('the floating header', () => {
    it('becomes the bar once the page scrolls, and an open menu stays', async () => {
        stubApi({}, signedInUser);
        renderAt('/');
        await openMenu();
        const header = document.querySelector('header');
        const scrollTo = (top: number) => {
            vi.stubGlobal('scrollY', top);
            fireEvent.scroll(document);
        };
        expect(header?.dataset.scrolled).toBeUndefined();
        scrollTo(300);
        expect(header?.dataset.scrolled).toBe('true');
        expect(
            screen.getByRole('dialog', { name: 'Account menu' }),
        ).toBeTruthy();
        scrollTo(0);
        expect(header?.dataset.scrolled).toBeUndefined();
    });
});

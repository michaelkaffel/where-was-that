import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderAt, signedInUser, stubApi } from '../test/harness';

const scrolledTo: string[] = [];

// jsdom draws nothing, so it neither scrolls nor opens a modal dialog.
beforeEach(() => {
    scrolledTo.length = 0;
    Element.prototype.scrollIntoView = function (this: Element) {
        scrolledTo.push(this.id);
    };
    HTMLDialogElement.prototype.showModal = function () {
        this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
        this.open = false;
        this.dispatchEvent(new Event('close'));
    };
});

const pitch = () => screen.queryByText('Need a website for your business?');

describe('The policy', () => {
    it('has a page of its own, open to anyone', async () => {
        stubApi();
        renderAt('/privacy');
        expect(
            screen.getByRole('heading', {
                level: 1,
                name: 'Privacy and accessibility',
            }),
        ).toBeTruthy();
        expect(document.title).toBe(
            'Privacy and accessibility · Where Was That',
        );
        expect(screen.getAllByRole('table')).toHaveLength(2);
        await waitFor(() => expect(pitch()).toBeTruthy());
        // On its own page, the footer's link goes there, not to a pop-up.
        await userEvent.click(
            screen.getByRole('link', { name: 'Accessibility' }),
        );
        expect(scrolledTo).toEqual(['accessibility']);
        expect(screen.queryByRole('dialog')).toBeNull();
    });

    it('keeps the line about the business from anyone signed in', async () => {
        stubApi({}, signedInUser);
        renderAt('/privacy');
        expect(
            await screen.findByRole('button', { name: /account/i }),
        ).toBeTruthy();
        expect(pitch()).toBeNull();
    });

    it('opens over a form without losing it', async () => {
        stubApi();
        const router = renderAt('/sign-up');
        expect(
            screen.getByText(/Accounts are for people 18 or older/),
        ).toBeTruthy();
        await userEvent.type(screen.getByLabelText('Your name'), 'Sam');
        await userEvent.click(
            screen.getByRole('link', { name: 'privacy policy' }),
        );
        expect(
            screen.getByRole('dialog', { name: 'Privacy and accessibility' }),
        ).toBeTruthy();
        await userEvent.click(screen.getByRole('button', { name: 'Close' }));
        expect(screen.queryByRole('dialog')).toBeNull();
        expect(router.state.location.pathname).toBe('/sign-up');
        expect(screen.getByLabelText('Your name')).toHaveProperty(
            'value',
            'Sam',
        );
    });

    it('opens at accessibility from the footer', async () => {
        stubApi();
        renderAt('/sign-in');
        await userEvent.click(
            screen.getByRole('link', { name: 'Accessibility' }),
        );
        expect(screen.getByRole('dialog')).toBeTruthy();
        expect(scrolledTo).toEqual(['accessibility']);
    });

    it('is linked from settings', async () => {
        stubApi(
            { '/api/auth/list-accounts': { body: [] } },
            { ...signedInUser, isDemo: true },
        );
        renderAt('/settings');
        expect(
            await screen.findByRole('link', {
                name: 'Privacy and accessibility',
            }),
        ).toBeTruthy();
    });
});

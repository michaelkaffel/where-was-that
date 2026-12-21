// The new address of an email change this tab started, so that coming back
// from a link can say which step it was (DESIGN.md, Account settings). Both
// links return to the same address, so the URL alone can't tell. Kept in
// sessionStorage: this tab only, gone when it closes. A link opened in
// another browser finds nothing here and gets the general notice.

const KEY = 'wwt.pendingEmail';

/** Storage can be blocked (some private modes), which throws: then nothing is kept. */
export const rememberPendingEmail = (email: string): void => {
    try {
        sessionStorage.setItem(KEY, email);
    } catch {
        // Without storage, the return shows the general notice.
    }
};

export const readPendingEmail = (): string | null => {
    try {
        return sessionStorage.getItem(KEY);
    } catch {
        return null;
    }
};

export const forgetPendingEmail = (): void => {
    try {
        sessionStorage.removeItem(KEY);
    } catch {
        // Nothing was kept.
    }
};

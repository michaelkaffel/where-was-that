// Which dashboard panes are closed on a phone (DESIGN.md, Dashboard). Kept on
// the device, as it's about that screen and not the account.

const keyFor = (title: string) => `wwt.pane-closed.${title}`;

export const isPaneClosed = (title: string): boolean => {
    try {
        return localStorage.getItem(keyFor(title)) !== null;
    } catch {
        // Storage is blocked: open, as at first.
        return false;
    }
};

export const rememberPane = (title: string, closed: boolean): void => {
    try {
        if (closed) localStorage.setItem(keyFor(title), '1');
        else localStorage.removeItem(keyFor(title));
    } catch {
        // Storage is blocked: it lasts until the page is left.
    }
};

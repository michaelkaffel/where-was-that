// Cloudflare Turnstile in the browser (DESIGN.md, Demo mode): it checks that a
// person is asking for a demo, usually without showing anything. Its script is
// loaded only once someone asks, so other visitors never contact it.

const SCRIPT =
    'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

/**
 * Which widget to use; a site key is public. Only staging and its previews
 * have one until launch: everything else uses Turnstile's test key, which
 * passes everyone, and whose tokens a real secret key refuses.
 */
const SITE_KEY =
    import.meta.env.MODE === 'staging'
        ? '0x4AAAAAAHE6xoONyGVxtQ4v'
        : '1x00000000000000000000AA';

type Turnstile = {
    render: (
        container: HTMLElement,
        options: {
            sitekey: string;
            appearance: 'interaction-only';
            callback: (token: string) => void;
            'error-callback': (code: string) => boolean;
            'timeout-callback': () => void;
            'unsupported-callback': () => void;
        },
    ) => string | undefined;
    remove: (widgetId: string) => void;
};

declare global {
    interface Window {
        turnstile?: Turnstile;
    }
}

let loading: Promise<Turnstile> | null = null;

const loadScript = (): Promise<Turnstile> => {
    if (window.turnstile !== undefined) {
        return Promise.resolve(window.turnstile);
    }
    loading ??= new Promise<Turnstile>((resolve, reject) => {
        const script = document.createElement('script');
        const fail = () => {
            // So the next try starts over.
            loading = null;
            script.remove();
            reject(new Error('Turnstile didn’t load'));
        };
        script.src = SCRIPT;
        script.async = true;
        script.onload = () =>
            window.turnstile === undefined ? fail() : resolve(window.turnstile);
        script.onerror = fail;
        document.head.append(script);
    });
    return loading;
};

/**
 * A token to send with the request, good for one use. A visitor Turnstile
 * isn't sure about gets a checkbox in `container`. Throws when it can't check.
 */
export const checkVisitor = async (container: HTMLElement): Promise<string> => {
    const turnstile = await loadScript();
    let widgetId: string | undefined;
    try {
        return await new Promise<string>((resolve, reject) => {
            const fail = (reason: string) =>
                reject(new Error(`Turnstile: ${reason}`));
            widgetId = turnstile.render(container, {
                sitekey: SITE_KEY,
                appearance: 'interaction-only',
                callback: resolve,
                'error-callback': (code) => {
                    fail(code);
                    // Handled here, so it needn't log a warning.
                    return true;
                },
                'timeout-callback': () => fail('timed out'),
                'unsupported-callback': () => fail('unsupported browser'),
            });
        });
    } finally {
        if (widgetId !== undefined) turnstile.remove(widgetId);
    }
};

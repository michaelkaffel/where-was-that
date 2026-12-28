// Calls to Better Auth's endpoints under /api/auth (DESIGN.md,
// Authentication). Plain fetch on the same origin: the session is an
// httpOnly cookie the browser sends itself, so nothing here stores a token.

/** Where the links in auth emails send the browser (see the pages). */
export const VERIFIED_PATH = '/verified';
export const RESET_PASSWORD_PATH = '/reset-password';
export const KEEP_DEMO_PATH = '/keep-demo';

export type AuthResult =
    { ok: true; data: unknown } | { ok: false; status: number; code: string };

/** Codes for failures that never reached the API or had no code. */
export const NETWORK_ERROR = 'network_error';
export const UNKNOWN_ERROR = 'unknown_error';

/** The error code in an answer: Better Auth's `code`, or the API's `error.code`. */
const codeOf = (body: unknown): string => {
    if (typeof body !== 'object' || body === null) return UNKNOWN_ERROR;
    const { code, error } = body as { code?: unknown; error?: unknown };
    if (typeof code === 'string') return code;
    if (typeof error === 'object' && error !== null) {
        const nested = (error as { code?: unknown }).code;
        if (typeof nested === 'string') return nested;
    }
    return UNKNOWN_ERROR;
};

const post = async (path: string, body: unknown): Promise<AuthResult> => {
    let res: Response;
    try {
        res = await fetch(`/api/auth${path}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body),
        });
    } catch {
        return { ok: false, status: 0, code: NETWORK_ERROR };
    }
    const data: unknown = await res.json().catch(() => null);
    return res.ok
        ? { ok: true, data }
        : { ok: false, status: res.status, code: codeOf(data) };
};

export const signInWithEmail = (email: string, password: string) =>
    post('/sign-in/email', {
        email,
        password,
        // An unverified account gets a fresh link, which returns here.
        callbackURL: VERIFIED_PATH,
    });

export const signUpWithEmail = (fields: {
    name: string;
    username: string;
    email: string;
    password: string;
}) => post('/sign-up/email', { ...fields, callbackURL: VERIFIED_PATH });

export const resendVerification = (email: string) =>
    post('/send-verification-email', { email, callbackURL: VERIFIED_PATH });

export const requestPasswordReset = (email: string) =>
    post('/request-password-reset', { email, redirectTo: RESET_PASSWORD_PATH });

export const resetPassword = (token: string, newPassword: string) =>
    post('/reset-password', { token, newPassword });

/** Makes a demo account and signs in to it, with Turnstile's token. */
export const startDemo = (token: string) => post('/sign-in/demo', { token });

/**
 * Asks to keep the demo as a real account: a link is emailed, and opening it
 * does the rest.
 */
export const keepDemo = (fields: {
    name: string;
    username: string;
    email: string;
    password: string;
}) => post('/keep-demo', fields);

export const signOut = () => post('/sign-out', {});

/**
 * Sends the browser to Google, when the API answered Google's address (and
 * nowhere else, whatever the answer says).
 */
const goToGoogle = (result: AuthResult): AuthResult => {
    if (!result.ok) return result;
    const { url } = (result.data ?? {}) as { url?: unknown };
    if (
        typeof url !== 'string' ||
        !url.startsWith('https://accounts.google.com/')
    ) {
        return { ok: false, status: 0, code: UNKNOWN_ERROR };
    }
    window.location.assign(url);
    return result;
};

/**
 * Starts a Google sign-in: the API answers Google's address, with PKCE and a
 * state tied to this browser by a cookie, and the browser goes there. Google
 * returns to the API, which sends the browser on to `returnTo`. `keepDemo`
 * makes the demo this browser is in the account it signs in to.
 */
export const startGoogleSignIn = async (
    returnTo: string,
    { keepDemo = false } = {},
): Promise<AuthResult> => {
    const result = await post('/sign-in/social', {
        provider: 'google',
        callbackURL: returnTo,
        // Failures land on a page that explains them.
        errorCallbackURL: keepDemo ? KEEP_DEMO_PATH : '/sign-in',
        newUserCallbackURL: returnTo,
        ...(keepDemo ? { additionalData: { keepDemo: true } } : {}),
    });
    return goToGoogle(result);
};

export type SessionUser = {
    id: string;
    name: string;
    email: string;
    username: string;
    /** Null without a photo of their own. */
    avatarKey: string | null;
    /** Shows the way to the admin panel. The API checks for itself. */
    isAdmin?: boolean;
    /** A temporary account, walled off from real ones. */
    isDemo?: boolean;
};

/** How long to wait for get-session, so a stalled answer can be retried. */
const SESSION_TIMEOUT_MS = 10_000;

/** The signed-in user, or null. Throws when the API can't say. */
export const getSession = async (): Promise<SessionUser | null> => {
    const res = await fetch('/api/auth/get-session', {
        signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`get-session answered ${res.status}`);
    const body = (await res.json()) as { user?: SessionUser } | null;
    return body?.user ?? null;
};

// The account settings page (DESIGN.md, Account settings). Every call acts on
// the signed-in user only; the API ignores anything else the body names.

/** Where the settings page's email and Google links return. */
export const SETTINGS_PATH = '/settings';

/** A way to sign in: a password (`credential`) or a Google link. */
export type SignInMethod = { id: string; providerId: string };

/** The account's ways to sign in, with the row ids that unlinking needs. */
export const listSignInMethods = async (): Promise<SignInMethod[]> => {
    const res = await fetch('/api/auth/list-accounts');
    if (!res.ok) throw new Error(`list-accounts answered ${res.status}`);
    const body = (await res.json()) as unknown;
    if (!Array.isArray(body)) return [];
    return body.flatMap((entry: unknown) => {
        const { id, providerId } = (entry ?? {}) as Record<string, unknown>;
        return typeof id === 'string' && typeof providerId === 'string'
            ? [{ id, providerId }]
            : [];
    });
};

/** Changes the display name, the username, or both. */
export const updateProfile = (fields: { name?: string; username?: string }) =>
    post('/update-user', fields);

/**
 * Starts an email change: the current address gets a link to approve it,
 * then the new address one to confirm it. Both links return to settings.
 */
export const changeEmail = (newEmail: string) =>
    post('/change-email', {
        newEmail,
        callbackURL: `${SETTINGS_PATH}?email=link`,
    });

/** Changes the password and signs out every other device. */
export const changePassword = (currentPassword: string, newPassword: string) =>
    post('/change-password', {
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
    });

/**
 * Links a Google account: the browser goes to Google, then back to settings,
 * with `?google=linked`, or `?google=failed&error=…`.
 */
export const linkGoogle = async (): Promise<AuthResult> => {
    const result = await post('/link-social', {
        provider: 'google',
        callbackURL: `${SETTINGS_PATH}?google=linked`,
        errorCallbackURL: `${SETTINGS_PATH}?google=failed`,
    });
    return goToGoogle(result);
};

/** Unlinks a way to sign in, by its row id from listSignInMethods. */
export const unlinkSignInMethod = (accountId: string) =>
    post('/unlink-account', { accountId });

/**
 * Deletes the account at once: with the password, or without one within
 * five minutes of signing in (a fresh Google sign-in).
 */
export const deleteAccount = (password?: string) =>
    post('/delete-user', password === undefined ? {} : { password });

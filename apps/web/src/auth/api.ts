// Calls to Better Auth's endpoints under /api/auth (DESIGN.md,
// Authentication). Plain fetch on the same origin: the session is an
// httpOnly cookie the browser sends itself, so nothing here stores a token.

/** Where the links in auth emails send the browser (see the pages). */
export const VERIFIED_PATH = '/verified';
export const RESET_PASSWORD_PATH = '/reset-password';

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

export const signOut = () => post('/sign-out', {});

/**
 * Starts a Google sign-in: the API answers Google's address, with PKCE and a
 * state tied to this browser by a cookie, and the browser goes there. Google
 * returns to the API, which sends the browser on to `returnTo`.
 */
export const startGoogleSignIn = async (
    returnTo: string,
): Promise<AuthResult> => {
    const result = await post('/sign-in/social', {
        provider: 'google',
        callbackURL: returnTo,
        // Failures land on the sign-in page, which explains them.
        errorCallbackURL: '/sign-in',
        newUserCallbackURL: returnTo,
    });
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

export type SessionUser = {
    id: string;
    name: string;
    email: string;
    username: string;
};

/** The signed-in user, or null. */
export const getSession = async (): Promise<SessionUser | null> => {
    const res = await fetch('/api/auth/get-session');
    if (!res.ok) throw new Error(`get-session answered ${res.status}`);
    const body = (await res.json()) as { user?: SessionUser } | null;
    return body?.user ?? null;
};

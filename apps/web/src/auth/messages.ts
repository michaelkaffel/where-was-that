import { NETWORK_ERROR } from './api';

// What each failure means to the person at the form. Codes are Better
// Auth's, the API's own (rate_limited) or Google's return (`?error=`). The
// sign-in message is the same for a wrong password and an unknown email, as
// the API's answer is.

const MESSAGES: Record<string, string> = {
    INVALID_EMAIL_OR_PASSWORD:
        'That email and password don’t match an account.',
    USERNAME_IS_ALREADY_TAKEN: 'That username is taken. Try another.',
    INVALID_USERNAME:
        'Usernames use lowercase letters, numbers, underscores and dots.',
    USERNAME_TOO_SHORT: 'Usernames need at least 3 characters.',
    USERNAME_TOO_LONG: 'Usernames can have at most 30 characters.',
    PASSWORD_TOO_SHORT: 'Use at least 8 characters for your password.',
    PASSWORD_TOO_LONG: 'Use at most 128 characters for your password.',
    INVALID_EMAIL: 'Enter a valid email address.',
    INVALID_TOKEN:
        'That link has expired or was already used. Ask for a new one below.',
    rate_limited: 'Too many attempts. Wait a minute, then try again.',
    [NETWORK_ERROR]:
        'Couldn’t reach Where Was That. Check your connection and try again.',
    // Google sign-in, from `/sign-in?error=…`.
    access_denied: 'Google sign-in was cancelled.',
    email_not_verified:
        'Google hasn’t verified that email address, so it can’t be used to sign in.',
};

const FALLBACK = 'Something went wrong. Please try again.';
const GOOGLE_FALLBACK = 'Google sign-in didn’t work. Please try again.';

export const messageFor = (code: string): string => MESSAGES[code] ?? FALLBACK;

export const googleMessageFor = (code: string): string =>
    MESSAGES[code] ?? GOOGLE_FALLBACK;

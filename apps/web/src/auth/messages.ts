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
    // Account settings.
    INVALID_DISPLAY_NAME: 'Use 1 to 50 characters for your name.',
    INVALID_PASSWORD: 'That password isn’t right.',
    CREDENTIAL_ACCOUNT_NOT_FOUND: 'Your account doesn’t have a password.',
    SESSION_EXPIRED:
        'For your security, sign in again, then come back within 5 minutes.',
    SESSION_NOT_FRESH:
        'For your security, sign in again, then come back within 5 minutes.',
    FAILED_TO_UNLINK_LAST_ACCOUNT:
        'Google is your only way to sign in, so it can’t be unlinked.',
    SYSTEM_ACCOUNT: 'This account can’t be deleted.',
    // Demo mode.
    DEMO_CHECK_FAILED:
        'Couldn’t check that you’re a person. Reload the page and try again.',
    DEMO_UNAVAILABLE: 'The demo isn’t available right now. Try again later.',
    DEMO_ACCOUNT: 'A demo account can’t do that.',
    DEMO_ENDED: 'This demo has ended, so it can’t be kept.',
    DEMO_LINK:
        'That link has expired or was already used. Only the latest one we sent works.',
    DEMO_EMAIL_TAKEN:
        'That email now has an account of its own. Use another to keep this demo.',
    DEMO_GOOGLE_TAKEN:
        'You already have an account with that Google login. Use another to keep this demo, or sign out and sign in to it.',
    demo_account: 'A demo account can’t do that.',
    // Linking Google, from `/settings?google=failed&error=…`.
    email_does_not_match:
        'That Google account uses a different email. Link the Google account for your email on Where Was That.',
    account_already_linked_to_different_user:
        'That Google account is already linked to another Where Was That account.',
    // Email links that return to settings with `?error=`.
    TOKEN_EXPIRED: 'That link has expired. Start the change again.',
    INVALID_USER:
        'That link is for another account. Sign out, then open it again.',
};

const FALLBACK = 'Something went wrong. Please try again.';
const GOOGLE_FALLBACK = 'Google sign-in didn’t work. Please try again.';

export const messageFor = (code: string): string => MESSAGES[code] ?? FALLBACK;

export const googleMessageFor = (code: string): string =>
    MESSAGES[code] ?? GOOGLE_FALLBACK;

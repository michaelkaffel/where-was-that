// A stand-in for Google's token endpoint, for tests of Google login.

export const CLIENT_ID = 'test-client.apps.googleusercontent.com';

export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';

export type Profile = {
    sub: string;
    email: string;
    email_verified: boolean;
    name?: string;
    picture?: string;
};

const base64url = (value: object) =>
    btoa(JSON.stringify(value))
        .replaceAll('=', '')
        .replaceAll('+', '-')
        .replaceAll('/', '_');

/** Google's ID token for a profile (Better Auth reads it, from Google's own answer). */
const idToken = (profile: Profile) => {
    const now = Math.floor(Date.now() / 1000);
    return [
        base64url({ alg: 'RS256', kid: 'test' }),
        base64url({
            iss: 'https://accounts.google.com',
            aud: CLIENT_ID,
            iat: now,
            exp: now + 3600,
            ...profile,
        }),
        'signature',
    ].join('.');
};

/** What Google answers when the app trades in a sign-in's code. */
export const googleTokens = (profile: Profile): Response =>
    Response.json({
        access_token: 'google-access-token',
        id_token: idToken(profile),
        token_type: 'Bearer',
        expires_in: 3600,
        scope: 'openid email profile',
    });

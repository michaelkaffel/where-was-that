import { apiErrorSchema } from '@wwt/shared';
import { env } from 'cloudflare:test';
import { expect } from 'vitest';
import app from '../src/index';
import { authClient, LOCAL, sessionCookie, userByEmail } from './auth-client';

// Helpers for tests of the app's own signed-in routes.

export type SignedInUser = { cookie: string; userId: string };

/** Makes signed-in users for one test file; see authClient for the prefixes. */
export const userFactory = (prefixes: Parameters<typeof authClient>[0]) => {
    const { freshEmail, signUpVerified } = authClient(prefixes);
    return async (): Promise<SignedInUser> => {
        const email = freshEmail();
        const cookie = sessionCookie(await signUpVerified({ email }));
        const user = await userByEmail(email);
        if (user === undefined) throw new Error('No user after sign-up');
        return { cookie, userId: user.id };
    };
};

/** A request as the app's own page sends it. */
export const send = (
    method: string,
    path: string,
    { cookie, body }: { cookie?: string; body?: unknown } = {},
) =>
    app.request(
        `${LOCAL}/api${path}`,
        {
            method,
            body: body === undefined ? undefined : JSON.stringify(body),
            headers: {
                origin: LOCAL,
                'sec-fetch-site': 'same-origin',
                'content-type': 'application/json',
                ...(cookie === undefined ? {} : { cookie }),
            },
        },
        env,
    );

export const expectError = async (
    res: Response,
    status: number,
    code: string,
) => {
    expect(res.status).toBe(status);
    expect(apiErrorSchema.parse(await res.json()).error.code).toBe(code);
};

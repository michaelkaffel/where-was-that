import { env } from 'cloudflare:test';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import { createDb } from '../src/db';
import { users } from '../src/db/schema';
import app from '../src/index';

// Helpers for tests that use Better Auth's endpoints as the app's pages do:
// requests from our own origin, a mailbox read from the log, and the session
// cookie to send back.

export const db = createDb(env.DB);

export const LOCAL = 'http://localhost';
export const PASSWORD = 'correct horse battery staple';

export type SentEmail = { to: string; subject: string; text: string };

/**
 * One test file's client. `ipPrefix` gives the file its own caller addresses
 * (a different one for every request, so tests stay under the per-caller
 * rate limit; rate-limit.test.ts tests the limits themselves), and
 * `emailPrefix` its own email addresses, since the test database lasts for
 * the file.
 */
export const authClient = ({
    ipPrefix,
    emailPrefix,
}: {
    ipPrefix: string;
    emailPrefix: string;
}) => {
    let requests = 0;
    const nextIp = () => `${ipPrefix}.${++requests % 250}`;

    /** A request as the app's own page sends it (see the same-origin check). */
    const call = (
        path: string,
        {
            body,
            cookie,
            origin = LOCAL,
        }: { body?: unknown; cookie?: string; origin?: string } = {},
    ) =>
        app.request(
            `${origin}/api/auth${path}`,
            {
                method: body === undefined ? 'GET' : 'POST',
                body: body === undefined ? undefined : JSON.stringify(body),
                headers: {
                    origin,
                    'sec-fetch-site': 'same-origin',
                    'content-type': 'application/json',
                    'cf-connecting-ip': nextIp(),
                    ...(cookie === undefined ? {} : { cookie }),
                },
            },
            env,
        );

    let counter = 0;
    /** A fresh email per test. */
    const freshEmail = () => `${emailPrefix}${++counter}@example.com`;

    const signUp = (fields: Record<string, unknown>, origin?: string) =>
        call('/sign-up/email', {
            body: { name: 'Sam Walker', password: PASSWORD, ...fields },
            origin,
        });

    /**
     * Email is written to the log in tests (EMAIL_DELIVERY is `log`), so the
     * mailbox is what console.info received.
     */
    let mailbox: SentEmail[] = [];
    beforeEach(() => {
        mailbox = [];
        vi.spyOn(console, 'info').mockImplementation(
            (_label: unknown, email: unknown) => {
                mailbox.push(email as SentEmail);
            },
        );
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    const emailsTo = (to: string) => mailbox.filter((email) => email.to === to);

    /** The link in the latest email to `to`: the last line of its text. */
    const linkTo = (to: string): URL => {
        const latest = emailsTo(to).at(-1);
        expect(latest).toBeDefined();
        return new URL(latest?.text.split('\n').at(-1) ?? '');
    };

    /** Opens a link from an email, as a browser would: a GET, no redirects followed. */
    const open = (link: URL, cookie?: string) =>
        app.request(
            link.href,
            {
                headers: {
                    'cf-connecting-ip': nextIp(),
                    ...(cookie === undefined ? {} : { cookie }),
                },
            },
            env,
        );

    /** Signs up and follows the verification link, which signs the user in. */
    const signUpVerified = async (
        fields: Record<string, unknown> & { email: string },
        origin?: string,
    ) => {
        expect((await signUp(fields, origin)).status).toBe(200);
        return open(linkTo(fields.email.toLowerCase()));
    };

    return {
        call,
        freshEmail,
        signUp,
        emailsTo,
        linkTo,
        open,
        signUpVerified,
    };
};

/** The `name=value` pair of a Set-Cookie header, for sending it back. */
export const sessionCookie = (res: Response): string => {
    const header = res.headers
        .getSetCookie()
        .find((cookie) => cookie.includes('.session_token='));
    expect(header).toBeDefined();
    return (header ?? '').split(';')[0] ?? '';
};

export const userByEmail = async (email: string) => {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user;
};

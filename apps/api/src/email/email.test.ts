import { env } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sendEmail } from './send';
import { passwordResetEmail, verificationEmail } from './templates';

afterEach(() => {
    vi.restoreAllMocks();
});

const url =
    'https://beta.where-was-that.com/api/auth/verify-email?token=abc&callbackURL=%2F';

describe('templates', () => {
    it('put the link last in the text, and in the HTML', () => {
        for (const email of [
            verificationEmail({ email: 'sam@example.com', name: 'Sam' }, url),
            passwordResetEmail({ email: 'sam@example.com', name: 'Sam' }, url),
        ]) {
            expect(email.to).toBe('sam@example.com');
            expect(email.text.split('\n').at(-1)).toBe(url);
            expect(email.html).toContain(
                `href="${url.replaceAll('&', '&amp;')}"`,
            );
        }
    });

    it("escape the user's name in the HTML", () => {
        const email = verificationEmail(
            {
                email: 'x@example.com',
                name: '<img src=x onerror=alert(1)> & "co"',
            },
            url,
        );
        expect(email.html).not.toContain('<img');
        expect(email.html).toContain(
            '&lt;img src=x onerror=alert(1)&gt; &amp; &quot;co&quot;',
        );
    });
});

describe('sendEmail', () => {
    const email = verificationEmail(
        { email: 'sam@example.com', name: 'Sam' },
        url,
    );
    const resendEnv = {
        ...env,
        EMAIL_DELIVERY: 'resend',
        RESEND_API_KEY: 're_test_key',
    } as Env;

    it('logs instead of sending when delivery is log', () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        const info = vi.spyOn(console, 'info').mockImplementation(() => {});
        sendEmail(env, email);
        expect(info).toHaveBeenCalledWith(expect.any(String), {
            to: email.to,
            subject: email.subject,
            text: email.text,
        });
        expect(fetchSpy).not.toHaveBeenCalled();
    });

    it("posts to Resend's API from the configured sender", async () => {
        const fetchSpy = vi
            .spyOn(globalThis, 'fetch')
            .mockResolvedValue(Response.json({ id: 'sent' }));
        sendEmail(resendEnv, email);
        await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledOnce());

        const [target, init] = fetchSpy.mock.calls[0] ?? [];
        expect(target).toBe('https://api.resend.com/emails');
        expect(init?.method).toBe('POST');
        expect(new Headers(init?.headers).get('authorization')).toBe(
            'Bearer re_test_key',
        );
        expect(
            JSON.parse(typeof init?.body === 'string' ? init.body : ''),
        ).toEqual({
            from: 'Where Was That <noreply@where-was-that.com>',
            to: ['sam@example.com'],
            subject: email.subject,
            text: email.text,
            html: email.html,
        });
    });

    it('logs a refusal as an error rather than throwing', async () => {
        vi.spyOn(globalThis, 'fetch').mockResolvedValue(
            new Response('{"message":"domain not verified"}', { status: 403 }),
        );
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        expect(() => sendEmail(resendEnv, email)).not.toThrow();
        await vi.waitFor(() => expect(error).toHaveBeenCalledOnce());
        expect(String(error.mock.calls[0]?.[0])).toContain('403');
        expect(String(error.mock.calls[0]?.[0])).not.toContain('re_test_key');
    });

    it('logs an error when the key is missing', async () => {
        const error = vi.spyOn(console, 'error').mockImplementation(() => {});
        sendEmail({ ...resendEnv, RESEND_API_KEY: '' }, email);
        await vi.waitFor(() => expect(error).toHaveBeenCalledOnce());
        expect(String(error.mock.calls[0]?.[0])).toContain('RESEND_API_KEY');
    });
});

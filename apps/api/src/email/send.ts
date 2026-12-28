import { waitUntil } from 'cloudflare:workers';

// Sending email (DESIGN.md, Authentication: Email). Staging, previews and
// production send through Resend's API; local dev and tests write each email
// to the log instead, so nothing leaves the machine and tests can read the
// links. EMAIL_DELIVERY in apps/web/cloudflare.config.ts picks which.

export type Email = {
    to: string;
    subject: string;
    text: string;
    html: string;
};

const RESEND_URL = 'https://api.resend.com/emails';

const sendWithResend = async (env: Env, email: Email): Promise<void> => {
    const key = env.RESEND_API_KEY;
    if (typeof key !== 'string' || key === '') {
        throw new Error(
            'RESEND_API_KEY is missing; see DESIGN.md, Environments: Secrets.',
        );
    }
    const res = await fetch(RESEND_URL, {
        method: 'POST',
        headers: {
            authorization: `Bearer ${key}`,
            'content-type': 'application/json',
        },
        body: JSON.stringify({
            from: env.EMAIL_FROM,
            to: [email.to],
            subject: email.subject,
            text: email.text,
            html: email.html,
        }),
    });
    if (!res.ok) {
        // Resend's error names the problem (such as an unverified domain);
        // it never echoes the key.
        throw new Error(
            `Resend refused an email (${res.status}): ${await res.text()}`,
        );
    }
};

/**
 * Sends an email without waiting for it. Delivery runs after the response
 * (waitUntil), so a response takes the same time whether or not an email was
 * sent, and can't reveal whether an account exists. A failure is logged, which
 * Workers Issues picks up.
 */
export const sendEmail = (env: Env, email: Email): void => {
    // The app's own accounts and demos have addresses that can't get mail.
    if (email.to.endsWith('.invalid')) return;
    if (env.EMAIL_DELIVERY === 'log') {
        console.info('Email (not sent: EMAIL_DELIVERY is log)', {
            to: email.to,
            subject: email.subject,
            text: email.text,
        });
        return;
    }
    waitUntil(
        sendWithResend(env, email).catch((error: unknown) => {
            console.error(error, { subject: email.subject });
        }),
    );
};

import type { Email } from './send';

// The auth emails, as plain text and simple HTML. Their look comes with the
// frontend redesign (build step 9); for now they say what's needed and no more.

const escapeHtml = (text: string): string =>
    text
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#39;');

const html = (paragraphs: string[], link: { url: string; label: string }) =>
    [
        '<!doctype html>',
        '<html><body style="font-family: system-ui, sans-serif; line-height: 1.5; color: #1f2933;">',
        ...paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`),
        `<p><a href="${escapeHtml(link.url)}" style="color: #2f6f4f;">${escapeHtml(link.label)}</a></p>`,
        '<p style="color: #616e7c; font-size: 0.9em;">Where Was That</p>',
        '</body></html>',
    ].join('\n');

type Recipient = { email: string; name: string };

/** The link that verifies a new account's email and signs them in. */
export const verificationEmail = (user: Recipient, url: string): Email => {
    const lines = [
        `Hi ${user.name},`,
        'Confirm your email address to finish setting up your Where Was That account. The link works for 24 hours.',
        "If you didn't sign up, you can ignore this email.",
    ];
    return {
        to: user.email,
        subject: 'Confirm your email for Where Was That',
        text: [...lines, url].join('\n\n'),
        html: html(lines, { url, label: 'Confirm my email' }),
    };
};

/** The single-use link to set a new password. */
export const passwordResetEmail = (user: Recipient, url: string): Email => {
    const lines = [
        `Hi ${user.name},`,
        'Someone asked to reset the password for your Where Was That account. The link works once, for 30 minutes.',
        "If it wasn't you, ignore this email: your password stays the same.",
    ];
    return {
        to: user.email,
        subject: 'Reset your Where Was That password',
        text: [...lines, url].join('\n\n'),
        html: html(lines, { url, label: 'Set a new password' }),
    };
};

/**
 * The first step of an email change, sent to the current address: the owner
 * approves moving the account to `newEmail` (DESIGN.md, Account settings).
 */
export const emailChangeApprovalEmail = (
    user: Recipient,
    newEmail: string,
    url: string,
): Email => {
    const lines = [
        `Hi ${user.name},`,
        `Someone asked to change the email on your Where Was That account to ${newEmail}. Approve it, and we'll send a link to that address to finish the change. The link works for 24 hours.`,
        "If it wasn't you, ignore this email: your email stays the same. Then change your password, since someone else may be signed in to your account.",
    ];
    return {
        to: user.email,
        subject: 'Approve the new email for your Where Was That account',
        text: [...lines, url].join('\n\n'),
        html: html(lines, { url, label: 'Approve the change' }),
    };
};

/** The second step of an email change, sent to the new address. */
export const newEmailVerificationEmail = (
    user: Recipient,
    url: string,
): Email => {
    const lines = [
        `Hi ${user.name},`,
        'Confirm this address to make it the email for your Where Was That account. The link works for 24 hours.',
        "If you didn't ask for this, you can ignore this email.",
    ];
    return {
        to: user.email,
        subject: 'Confirm your new email for Where Was That',
        text: [...lines, url].join('\n\n'),
        html: html(lines, { url, label: 'Confirm my new email' }),
    };
};

/** The link that turns a demo into a real account (DESIGN.md, Demo mode). */
export const keepDemoEmail = (user: Recipient, url: string): Email => {
    const lines = [
        `Hi ${user.name},`,
        'Confirm your email address to keep your Where Was That demo as your own account. The places you added stay, and the sample ones go. The link works once, for up to 24 hours.',
        "If you didn't ask for this, ignore this email: no account is made.",
    ];
    return {
        to: user.email,
        subject: 'Confirm your email to keep your Where Was That demo',
        text: [...lines, url].join('\n\n'),
        html: html(lines, { url, label: 'Keep my demo' }),
    };
};

/** Sent instead when the address already has an account. */
export const keepDemoTakenEmail = (email: string, url: string): Email => {
    const lines = [
        'Someone tried to keep a Where Was That demo with this email address, but it already has an account. Nothing has changed.',
        "If it was you, sign in to that account, or keep the demo with another address. If you've forgotten the password, you can reset it from the sign-in page.",
        "If it wasn't you, you can ignore this email.",
    ];
    return {
        to: email,
        subject: 'You already have a Where Was That account',
        text: [...lines, url].join('\n\n'),
        html: html(lines, { url, label: 'Sign in' }),
    };
};

import * as z from 'zod';

// Cloudflare Turnstile's server side (DESIGN.md, Demo mode): the browser's
// token proves nothing until Cloudflare confirms it.

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

const TIMEOUT_MS = 5_000;

const answerSchema = z.object({
    success: z.boolean(),
    'error-codes': z.array(z.string()).default([]),
});

/** What a bad or used-up token gets; anything else is a fault of ours or theirs. */
const REFUSED = new Set(['invalid-input-response', 'timeout-or-duplicate']);

/**
 * Whether Cloudflare vouches for a token, which works once and for five
 * minutes. Throws when it can't say, as with a wrong secret.
 */
export const passesTurnstile = async (
    env: Env,
    token: string,
    ip: string | null,
): Promise<boolean> => {
    const secret = env.TURNSTILE_SECRET_KEY;
    if (typeof secret !== 'string' || secret === '') {
        throw new Error(
            'TURNSTILE_SECRET_KEY is missing; see DESIGN.md, Environments: Secrets.',
        );
    }
    const res = await fetch(VERIFY_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            secret,
            response: token,
            ...(ip !== null && { remoteip: ip }),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const { success, 'error-codes': codes } = answerSchema.parse(
        await res.json(),
    );
    if (!success && !codes.some((code) => REFUSED.has(code))) {
        throw new Error(`Turnstile couldn't check: ${codes.join(', ')}`);
    }
    return success;
};

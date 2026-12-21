import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

// Password hashing for Better Auth (DESIGN.md, Authentication): PBKDF2 with
// SHA-256, in place of Better Auth's default scrypt, which is too CPU-heavy
// for Workers. Each hash carries its own settings, so the iteration count can
// be raised later without breaking existing hashes:
//
//     pbkdf2-sha256$600000$<salt, base64>$<hash, base64>
//
// It runs in JavaScript (@noble/hashes), not Web Crypto: Cloudflare refuses
// PBKDF2 above 100,000 iterations in both Web Crypto and node:crypto, though
// the local runtime doesn't (measured on 2026-12-20). About a second of CPU
// per hash on Workers. The output is standard PBKDF2, the same as Web
// Crypto's, which password.test.ts checks.

const SCHEME = 'pbkdf2-sha256';

/** OWASP's recommendation for PBKDF2-HMAC-SHA256. */
export const PBKDF2_ITERATIONS = 600_000;

const SALT_BYTES = 16;
const HASH_BYTES = 32;

/**
 * Bounds on a stored iteration count. Hashes are only ever written by
 * hashPassword, so a count outside these is a corrupt row; the upper bound
 * keeps one from costing more than a few seconds of CPU.
 */
const MIN_ITERATIONS = 100_000;
const MAX_ITERATIONS = 2_000_000;

const encoder = new TextEncoder();

const toBase64 = (bytes: Uint8Array): string =>
    btoa(String.fromCharCode(...bytes));

const fromBase64 = (text: string): Uint8Array<ArrayBuffer> | null => {
    try {
        return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
    } catch {
        return null;
    }
};

const derive = async (
    password: string,
    salt: Uint8Array<ArrayBuffer>,
    iterations: number,
): Promise<Uint8Array<ArrayBuffer>> => {
    const hash = await pbkdf2Async(
        sha256,
        encoder.encode(password.normalize('NFKC')),
        salt,
        { c: iterations, dkLen: HASH_BYTES },
    );
    // A copy on a plain ArrayBuffer, as timingSafeEqual expects.
    return new Uint8Array(hash);
};

/** Hashes a password with a new random salt, at the current settings. */
export const hashPassword = async (password: string): Promise<string> => {
    const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
    const hash = await derive(password, salt, PBKDF2_ITERATIONS);
    return [SCHEME, PBKDF2_ITERATIONS, toBase64(salt), toBase64(hash)].join(
        '$',
    );
};

/**
 * Checks a password against a stored hash, using the settings stored with it.
 * The comparison takes the same time wherever the bytes differ. A malformed
 * hash never matches.
 */
export const verifyPassword = async ({
    hash,
    password,
}: {
    hash: string;
    password: string;
}): Promise<boolean> => {
    const parts = hash.split('$');
    if (parts.length !== 4 || parts[0] !== SCHEME) return false;
    const [, iterationsText = '', saltText = '', expectedText = ''] = parts;
    if (!/^\d+$/.test(iterationsText)) return false;
    const iterations = Number(iterationsText);
    if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) {
        return false;
    }
    const salt = fromBase64(saltText);
    const expected = fromBase64(expectedText);
    if (salt === null || salt.length === 0) return false;
    if (expected === null || expected.length !== HASH_BYTES) return false;

    const actual = await derive(password, salt, iterations);
    return crypto.subtle.timingSafeEqual(actual, expected);
};

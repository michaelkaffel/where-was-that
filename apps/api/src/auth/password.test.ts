import { describe, expect, it, vi } from 'vitest';
import { hashPassword, PBKDF2_ITERATIONS, verifyPassword } from './password';

describe('hashPassword', () => {
    it('stores the scheme and settings beside the hash', async () => {
        const hash = await hashPassword('correct horse battery staple');
        const [scheme, iterations, salt, digest] = hash.split('$');
        expect(scheme).toBe('pbkdf2-sha256');
        expect(Number(iterations)).toBe(PBKDF2_ITERATIONS);
        expect(PBKDF2_ITERATIONS).toBe(600_000);
        expect(atob(salt ?? '')).toHaveLength(16);
        expect(atob(digest ?? '')).toHaveLength(32);
    });

    // Cloudflare refuses Web Crypto PBKDF2 above 100,000 iterations, but the
    // local runtime allows it, so only this test would catch a switch back.
    it("doesn't use Web Crypto's PBKDF2, which Cloudflare caps", async () => {
        const deriveBits = vi.spyOn(crypto.subtle, 'deriveBits');
        const hash = await hashPassword('correct horse battery staple');
        await verifyPassword({
            hash,
            password: 'correct horse battery staple',
        });
        expect(deriveBits).not.toHaveBeenCalled();
        deriveBits.mockRestore();
    });

    it('salts every hash', async () => {
        const [first, second] = await Promise.all([
            hashPassword('same password'),
            hashPassword('same password'),
        ]);
        expect(first).not.toBe(second);
    });
});

describe('verifyPassword', () => {
    it('accepts the right password and refuses others', async () => {
        const hash = await hashPassword('correct horse battery staple');
        await expect(
            verifyPassword({ hash, password: 'correct horse battery staple' }),
        ).resolves.toBe(true);
        await expect(
            verifyPassword({ hash, password: 'correct horse battery stapler' }),
        ).resolves.toBe(false);
        await expect(verifyPassword({ hash, password: '' })).resolves.toBe(
            false,
        );
    });

    it('treats equivalent Unicode spellings as one password', async () => {
        // "é" as one code point, then as "e" plus a combining accent.
        const hash = await hashPassword('caf\u00e9 au lait');
        await expect(
            verifyPassword({ hash, password: 'cafe\u0301 au lait' }),
        ).resolves.toBe(true);
    });

    it('verifies with the settings stored in the hash', async () => {
        // A hash made at a lower count, as when the default is raised later.
        // Made with Web Crypto, so this also checks that our JavaScript
        // PBKDF2 gives the standard result.
        const salt = new Uint8Array(16).fill(7);
        const key = await crypto.subtle.importKey(
            'raw',
            new TextEncoder().encode('old password'),
            'PBKDF2',
            false,
            ['deriveBits'],
        );
        const bits = await crypto.subtle.deriveBits(
            { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 200_000 },
            key,
            256,
        );
        const toBase64 = (bytes: Uint8Array) =>
            btoa(String.fromCharCode(...bytes));
        const hash = `pbkdf2-sha256$200000$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
        await expect(
            verifyPassword({ hash, password: 'old password' }),
        ).resolves.toBe(true);
    });

    it.each([
        ['an empty string', ''],
        ['another scheme', 'scrypt$600000$AAAA$AAAA'],
        ['missing parts', 'pbkdf2-sha256$600000$AAAA'],
        [
            'a non-numeric count',
            'pbkdf2-sha256$6e5$AAAAAAAAAAAAAAAAAAAAAA==$AAAA',
        ],
        [
            'a count too low to trust',
            'pbkdf2-sha256$1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        ],
        [
            'a count too high to run',
            'pbkdf2-sha256$2000001$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
        ],
        ['bad base64', 'pbkdf2-sha256$600000$!!!$!!!'],
        [
            'a short digest',
            'pbkdf2-sha256$600000$AAAAAAAAAAAAAAAAAAAAAA==$AAAA',
        ],
    ])('refuses a malformed hash: %s', async (_case, hash) => {
        await expect(
            verifyPassword({ hash, password: 'anything' }),
        ).resolves.toBe(false);
    });
});

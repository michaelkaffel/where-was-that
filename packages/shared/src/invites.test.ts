import { describe, expect, it } from 'vitest';
import { inviteTokenSchema } from './invites';

// 32 random bytes in base64url without padding, as the API will make them.
const token = 'q3Xn0_kVb7Rr-2LwHf9aT1cYpZm6uJdEo4sGi8NhB5x';

describe('inviteTokenSchema', () => {
    it('accepts 32 random bytes in base64url', () => {
        expect(token).toHaveLength(43);
        expect(inviteTokenSchema.safeParse(token).success).toBe(true);
    });

    it('rejects a token of the wrong length', () => {
        expect(inviteTokenSchema.safeParse(token.slice(1)).success).toBe(false);
        expect(inviteTokenSchema.safeParse(`${token}A`).success).toBe(false);
    });

    it('rejects characters outside base64url, and padding', () => {
        expect(inviteTokenSchema.safeParse(`${token.slice(1)}+`).success).toBe(
            false,
        );
        expect(inviteTokenSchema.safeParse(`${token.slice(1)}=`).success).toBe(
            false,
        );
    });
});

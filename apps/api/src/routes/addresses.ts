import {
    type AddressAtPoint,
    addressAtSchema,
    type AddressMatches,
    addressSearchSchema,
} from '@wwt/shared';
import { type Context, Hono } from 'hono';
import { addressAt, searchAddresses } from '../addresses/geoapify';
import { ApiFailure } from '../http/failure';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseQuery } from '../http/validate';

/** Keeps one person from using up the day's lookups for everyone. */
const limitLookups = async (c: Context<SignedIn>): Promise<void> => {
    const { success } = await c.env.ADDRESS_RATE_LIMIT.limit({
        key: c.var.userId,
    });
    if (!success) {
        throw new ApiFailure(
            429,
            'rate_limited',
            'Too many searches. Try again in a minute.',
        );
    }
};

/**
 * /api/addresses: finding a pin by name or address, and the address at a pin
 * (DESIGN.md, Places and notes).
 */
const addresses = new Hono<SignedIn>()
    .use(requireUser())
    .get('/search', async (c) => {
        const { q } = parseQuery(c, addressSearchSchema);
        await limitLookups(c);
        return c.json<AddressMatches>({
            matches: await searchAddresses(c.env, q),
        });
    })
    .get('/at', async (c) => {
        const point = parseQuery(c, addressAtSchema);
        await limitLookups(c);
        return c.json<AddressAtPoint>({
            addressText: await addressAt(c.env, point),
        });
    });

export default addresses;

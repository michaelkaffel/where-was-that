import { addressAtPointSchema, addressMatchesSchema } from '@wwt/shared';
import { env } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    expectError,
    send,
    type SignedInUser,
    userFactory,
} from '../../test/api-client';
import { LOCAL } from '../../test/auth-client';
import app from '../index';

// Address search (DESIGN.md, Places and notes), with a stand-in for Geoapify
// that answers in its shape. The results are cut down from real ones.

const signedIn = userFactory({ ipPrefix: '198.18.7', emailPrefix: 'finder' });
let made: Promise<SignedInUser> | undefined;
const member = () => (made ??= signedIn());

const result = (
    name: string | undefined,
    formatted: string,
    extra: Record<string, unknown> = {},
) => ({
    name,
    formatted: `${formatted}, United States of America`,
    result_type: 'amenity',
    country_code: 'us',
    lat: 44,
    lon: -121,
    ...extra,
});

type Answer = unknown[] | number | Error;
let answers: Record<string, Answer>;
let asked: URL[];

beforeEach(() => {
    asked = [];
    answers = { search: [], autocomplete: [], reverse: [] };
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
        const url = new URL(
            input instanceof Request ? input.url : String(input),
        );
        asked.push(url);
        const answer = answers[url.pathname.split('/').at(-1) ?? ''];
        if (answer instanceof Error) return Promise.reject(answer);
        return Promise.resolve(
            typeof answer === 'number'
                ? new Response('no', { status: answer })
                : Response.json({ results: answer }),
        );
    });
});

afterEach(() => vi.restoreAllMocks());

const search = async (q: string) => {
    const query = new URLSearchParams({ q }).toString();
    return send('GET', `/addresses/search?${query}`, await member());
};

const matches = async (q: string) => {
    const res = await search(q);
    expect(res.status).toBe(200);
    return addressMatchesSchema.parse(await res.json()).matches;
};

const at = async (lat: number, lng: number) => {
    const res = await send(
        'GET',
        `/addresses/at?lat=${lat}&lng=${lng}`,
        await member(),
    );
    expect(res.status).toBe(200);
    return addressAtPointSchema.parse(await res.json()).addressText;
};

describe('GET /api/addresses/search', () => {
    it('puts the best-known place first, and streets last', async () => {
        answers.autocomplete = [
            result('Crater Lake Drive', 'Crater Lake Drive, Laredo, TX', {
                result_type: 'street',
            }),
        ];
        answers.search = [
            result('Crater Lake', 'Crater Lake, Juneau, AK', {
                lat: 58,
                rank: { importance: 0.13 },
            }),
            result('Crater Lake', 'Crater Lake, Klamath County, OR', {
                lat: 42.9,
                lon: -122.1,
                rank: { importance: 0.44 },
            }),
        ];
        const found = await matches('crater lake');
        expect(found.map(({ detail }) => detail)).toEqual([
            'Klamath County, OR',
            'Juneau, AK',
            'Laredo, TX',
        ]);
        expect(found[0]).toEqual({
            title: 'Crater Lake',
            detail: 'Klamath County, OR',
            addressText: 'Crater Lake, Klamath County, OR',
            lat: 42.9,
            lng: -122.1,
        });
    });

    it('leaves out repeats, and results missing a word', async () => {
        const rim = result('Tam McArthur Rim', 'Tam McArthur Rim, OR');
        answers.autocomplete = [rim, { ...rim, lat: 44.01 }];
        answers.search = [rim, result('Tam', 'Tam, TX')];
        expect(await matches('Tam McAr')).toHaveLength(1);
        // By its state's full name, and whatever the accents.
        answers.search = [
            result('Cañon Lake', 'Cañon Lake, OR', { state: 'Oregon' }),
        ];
        expect(await matches('canon lake oregon')).toHaveLength(1);
    });

    it('keeps street addresses in the order they came', async () => {
        answers.search = [
            result(undefined, '12 Northwest Oak Street, Bend, OR', {
                result_type: 'building',
                address_line1: '12 Northwest Oak Street',
            }),
        ];
        expect(await matches('12 NW Oak St, Bend')).toMatchObject([
            { title: '12 Northwest Oak Street', detail: 'Bend, OR' },
        ]);
    });

    it('sends only the text, as a parameter, to the one host', async () => {
        await matches('a&apiKey=x#/../ http://evil.example');
        expect(asked).toHaveLength(2);
        for (const url of asked) {
            expect(url.origin).toBe('https://api.geoapify.com');
            expect(url.searchParams.get('text')).toBe(
                'a&apiKey=x#/../ http://evil.example',
            );
            expect(url.searchParams.getAll('apiKey')).toEqual([
                'test-only-geoapify-key',
            ]);
        }
    });

    it('works with half of it down, and never logs the key', async () => {
        const logged = vi.spyOn(console, 'error').mockReturnValue();
        answers.autocomplete = new Error('at https://…?apiKey=test-only-geo');
        answers.search = [result('Zion', 'Zion, UT')];
        expect(await matches('zion')).toHaveLength(1);

        answers.search = 401;
        await expectError(
            await search('zion'),
            503,
            'address_search_unavailable',
        );
        expect(logged).toHaveBeenCalledTimes(3);
        expect(JSON.stringify(logged.mock.calls)).not.toContain('test-only');
    });

    it('is unavailable without a key, and asks nobody', async () => {
        const { cookie } = await member();
        const res = await app.request(
            `${LOCAL}/api/addresses/search?q=zion`,
            { headers: { cookie } },
            { ...env, GEOAPIFY_API_KEY: undefined },
        );
        await expectError(res, 503, 'address_search_unavailable');
        expect(asked).toEqual([]);
    });

    it('refuses short text, strangers and too many searches', async () => {
        await expectError(await search(' ab '), 400, 'invalid_request');
        await expectError(
            await send('GET', '/addresses/search?q=zion'),
            401,
            'unauthorized',
        );
        await expectError(
            await send('GET', '/addresses/at?lat=1&lng=1'),
            401,
            'unauthorized',
        );
        const { cookie } = await member();
        const res = await app.request(
            `${LOCAL}/api/addresses/search?q=zion`,
            { headers: { cookie } },
            {
                ...env,
                ADDRESS_RATE_LIMIT: {
                    limit: () => Promise.resolve({ success: false }),
                },
            },
        );
        await expectError(res, 429, 'rate_limited');
        expect(asked).toEqual([]);
    });
});

describe('GET /api/addresses/at', () => {
    it('gives the address right there', async () => {
        answers.reverse = [
            result(undefined, '12 Oak Street, Bend, OR 97702', {
                distance: 20,
            }),
        ];
        expect(await at(44.05, -121.3)).toBe('12 Oak Street, Bend, OR 97702');
        expect(asked[0]?.searchParams.get('lat')).toBe('44.05');
        expect(asked[0]?.searchParams.get('lon')).toBe('-121.3');
    });

    it('gives only the area when the nearest address is far', async () => {
        answers.reverse = [
            result(undefined, '63300 Three Creeks Road, Sisters, OR', {
                distance: 327,
                county: 'Deschutes County',
                state: 'Oregon',
            }),
        ];
        expect(await at(44.1, -121.6)).toBe('Deschutes County, Oregon');
    });

    it('gives nothing at sea', async () => {
        // As Geoapify answers there.
        answers.reverse = [
            { name: 'North Atlantic Ocean', formatted: '', address_line1: 0 },
        ];
        expect(await at(30, -40)).toBeNull();
        answers.reverse = [];
        expect(await at(30, -40)).toBeNull();
    });

    it('refuses a point that is not on Earth', async () => {
        const res = await send(
            'GET',
            '/addresses/at?lat=91&lng=0',
            await member(),
        );
        await expectError(res, 400, 'invalid_request');
    });
});

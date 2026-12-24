import {
    type AddressMatch,
    addressMatchSchema,
    type Coordinates,
} from '@wwt/shared';
import * as z from 'zod';
import { ApiFailure } from '../http/failure';

// Address search through Geoapify, on OpenStreetMap and other open data
// (DESIGN.md, Places and notes). Nothing about who is asking is sent.

const BASE = 'https://api.geoapify.com/v1/geocode/';
const TIMEOUT_MS = 6000;
const MOST_MATCHES = 6;

/** Where most people here go: favored, though the rest of the world is found. */
const BIAS = 'countrycode:us,ca,mx';

/** The parts of an answer used here. */
const resultSchema = z.object({
    name: z.string().optional(),
    result_type: z.string().optional(),
    formatted: z.string(),
    address_line1: z.string().optional(),
    city: z.string().optional(),
    county: z.string().optional(),
    state: z.string().optional(),
    state_code: z.string().optional(),
    country: z.string().optional(),
    country_code: z.string().optional(),
    lat: z.number(),
    lon: z.number(),
    /** Meters from the point asked about; reverse lookups only. */
    distance: z.number().optional(),
    /** How well known it is, from 0 to 1; missing for most addresses. */
    rank: z.object({ importance: z.number().optional() }).optional(),
});

type Result = z.infer<typeof resultSchema>;

const answerSchema = z.object({ results: z.array(z.unknown()) });

/** The usable results: a point at sea, for one, comes back half empty. */
const readResults = (answer: unknown): Result[] =>
    answerSchema.parse(answer).results.flatMap((each) => {
        const parsed = resultSchema.safeParse(each);
        return parsed.success ? [parsed.data] : [];
    });

const unavailable = () =>
    new ApiFailure(
        503,
        'address_search_unavailable',
        'Address search is unavailable',
    );

/**
 * Asks one Geoapify endpoint. The host is fixed and everything a person typed
 * is a query parameter. The address holds the key, so it's never logged, nor
 * is an error that might quote it.
 */
const ask = async (
    env: Env,
    endpoint: 'autocomplete' | 'search' | 'reverse',
    params: Record<string, string>,
): Promise<Result[]> => {
    if (!env.GEOAPIFY_API_KEY) throw unavailable();
    const query = new URLSearchParams({
        ...params,
        format: 'json',
        lang: 'en',
        apiKey: env.GEOAPIFY_API_KEY,
    });
    let status = 0;
    try {
        const res = await fetch(`${BASE}${endpoint}?${query.toString()}`, {
            signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        status = res.status;
        if (res.ok) return readResults(await res.json());
    } catch {
        // Reported below, without the error's own words.
    }
    console.error(
        `Geoapify ${endpoint} failed, status ${status === 0 ? 'none' : status}`,
    );
    throw unavailable();
};

/** Words without accents or punctuation, for comparing. */
const words = (text: string): string[] =>
    text
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter((word) => word !== '');

const COUNTRY = /, (United States of America|United States)$/;

const toMatch = (result: Result): AddressMatch | null => {
    const addressText = result.formatted.replace(COUNTRY, '').slice(0, 300);
    const title = result.name || result.address_line1 || addressText;
    const parsed = addressMatchSchema.safeParse({
        title,
        detail: addressText.startsWith(`${title}, `)
            ? addressText.slice(title.length + 2)
            : addressText === title
              ? ''
              : addressText,
        addressText,
        lat: result.lat,
        lng: result.lon,
    });
    return parsed.success ? parsed.data : null;
};

/** Whether every word typed, the last perhaps unfinished, is in the result. */
const hasEveryWord = (typed: string[], result: Result): boolean => {
    const found = words(
        [result.name, result.formatted, result.state, result.country].join(' '),
    );
    return typed.every((word) => found.some((each) => each.startsWith(word)));
};

/**
 * One thing listed twice, such as a campground and the road through it, or a
 * namesake that doesn't say where it is.
 */
const isRepeat = (listed: AddressMatch, match: AddressMatch): boolean =>
    listed.title === match.title &&
    (match.detail === '' ||
        (Math.abs(listed.lat - match.lat) < 0.02 &&
            Math.abs(listed.lng - match.lng) < 0.02));

/**
 * Puts both endpoints' answers in one list, the best known first, so "Crater
 * Lake" is Oregon's. An exact name counts for a little more, and streets come
 * after the places they're named for. Results missing a word that was typed
 * are left out, except with a house number: addresses are abbreviated too
 * many ways to compare, and Geoapify's own order is good for them.
 */
export const rankMatches = (q: string, results: Result[]): AddressMatch[] => {
    const typed = words(q);
    const isAddress = /^\s*\d/.test(q);
    const score = (result: Result) =>
        (result.rank?.importance ?? 0) +
        (words(result.name ?? '').join(' ') === typed.join(' ') ? 0.15 : 0) -
        (result.result_type === 'street' && !isAddress ? 1 : 0);
    const matches: AddressMatch[] = [];
    for (const result of results
        .filter((each) => isAddress || hasEveryWord(typed, each))
        .sort((a, b) => score(b) - score(a))) {
        const match = toMatch(result);
        if (match !== null && !matches.some((each) => isRepeat(each, match))) {
            matches.push(match);
        }
    }
    return matches.slice(0, MOST_MATCHES);
};

/**
 * Places and addresses matching what's typed so far. Two endpoints, since
 * each misses what the other finds: `autocomplete` knows unfinished words but
 * buries famous places under streets named for them, and `search` is the
 * other way round. One failing still leaves the other's answer.
 */
export const searchAddresses = async (
    env: Env,
    q: string,
): Promise<AddressMatch[]> => {
    const params = { text: q, bias: BIAS, limit: '10' };
    const answers = await Promise.allSettled([
        ask(env, 'search', params),
        ask(env, 'autocomplete', params),
    ]);
    const results = answers.flatMap((answer) =>
        answer.status === 'fulfilled' ? [answer.value] : [],
    );
    if (results.length === 0) throw unavailable();
    return rankMatches(q, results.flat());
};

/** Farther than this, an address belongs to somewhere else. */
const NEAR_METERS = 150;

/**
 * The address at a point. Out on a trail the nearest one can be a mile off,
 * so there it's only the town or county, and the state.
 */
export const addressAt = async (
    env: Env,
    { lat, lng }: Coordinates,
): Promise<string | null> => {
    const [nearest] = await ask(env, 'reverse', {
        lat: String(lat),
        lon: String(lng),
        limit: '1',
    });
    if (nearest === undefined) return null;
    if ((nearest.distance ?? 0) <= NEAR_METERS) {
        return toMatch(nearest)?.addressText ?? null;
    }
    const region = [
        nearest.county ?? nearest.city,
        nearest.state,
        nearest.country_code === 'us' ? undefined : nearest.country,
    ];
    return region.filter(Boolean).join(', ').slice(0, 300) || null;
};

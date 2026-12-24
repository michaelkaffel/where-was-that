import {
    addressAtPointSchema,
    ADDRESS_SEARCH_MIN_LENGTH,
    addressMatchesSchema,
    type Coordinates,
} from '@wwt/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { request, RequestError } from '../api/request';
import { messageFor } from '../auth/messages';

// Address search, through the API (DESIGN.md, Places and notes).

/** How long typing must pause before a search, to spare the day's lookups. */
const PAUSE_MS = 350;

const useSettled = (value: string): string => {
    const [settled, setSettled] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), PAUSE_MS);
        return () => clearTimeout(timer);
    }, [value]);
    return settled;
};

/** Matches for what's typed, once it pauses; the last ones stay meanwhile. */
export const useAddressSearch = (text: string, active: boolean) => {
    const typed = text.trim();
    const q = useSettled(typed);
    const enabled = active && q.length >= ADDRESS_SEARCH_MIN_LENGTH;
    const { data, error, isFetching } = useQuery({
        queryKey: ['addresses', q],
        queryFn: () =>
            request(
                `/addresses/search?${new URLSearchParams({ q }).toString()}`,
                addressMatchesSchema,
            ),
        enabled,
        placeholderData: keepPreviousData,
        staleTime: Infinity,
        retry: false,
    });
    return {
        matches: enabled ? data?.matches : undefined,
        error: enabled ? error : null,
        searching: enabled && (isFetching || q !== typed),
    };
};

/** The address at a point, or null when there's none, or no answer. */
export const lookUpAddress = async ({
    lat,
    lng,
}: Coordinates): Promise<string | null> => {
    const query = new URLSearchParams({ lat: String(lat), lng: String(lng) });
    try {
        const answer = await request(
            `/addresses/at?${query.toString()}`,
            addressAtPointSchema,
        );
        return answer.addressText;
    } catch {
        // Only a convenience: the field can be filled in by hand.
        return null;
    }
};

export const addressMessage = (error: Error): string => {
    const code = error instanceof RequestError ? error.code : '';
    return code === 'address_search_unavailable'
        ? 'Address search isn’t working right now. Tap the map or type coordinates instead.'
        : messageFor(code);
};

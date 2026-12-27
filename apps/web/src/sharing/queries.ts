import {
    type PlaceShareList,
    placeShareListSchema,
    type SetPlaceShares,
    type SharedPlaceList,
    sharedPlaceListSchema,
} from '@wwt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request, requestNothing, RequestError } from '../api/request';
import { useUpdateCached } from '../api/useUpdateCached';
import { messageFor } from '../auth/messages';
import { NOTIFICATIONS_KEY } from '../notifications/queries';
import { FRIENDS_KEY } from '../friends/queries';
import { SHARED_KEY, SHARES_KEY } from './keys';

// Sharing (DESIGN.md, Friends and sharing): who each of the user's places is
// shared with, and one cached list of what friends share with them.

const sharesKey = (placeId: string) => [...SHARES_KEY, placeId];

/** Who one of the user's places is shared with. */
export const useShares = (placeId: string) =>
    useQuery({
        queryKey: sharesKey(placeId),
        queryFn: () =>
            request(`/places/${placeId}/shares`, placeShareListSchema),
        select: (list) => list.shares,
    });

/** Shares the place with exactly these friends. */
export const useSetShares = (placeId: string) => {
    const client = useQueryClient();
    return useMutation({
        mutationFn: (shares: SetPlaceShares['shares']) =>
            request(`/places/${placeId}/shares`, placeShareListSchema, {
                method: 'PUT',
                body: { shares },
            }),
        onSuccess: async (list) => {
            await client.cancelQueries({ queryKey: sharesKey(placeId) });
            client.setQueryData<PlaceShareList>(sharesKey(placeId), list);
        },
        // Someone unfriended them since the list was shown.
        onError: (error) =>
            error instanceof RequestError && error.code === 'not_friends'
                ? Promise.all([
                      client.invalidateQueries({ queryKey: FRIENDS_KEY }),
                      client.invalidateQueries({
                          queryKey: sharesKey(placeId),
                      }),
                  ])
                : undefined,
    });
};

/** Every place shared with the user, the latest shared first. */
export const useSharedPlaces = () =>
    useQuery({
        queryKey: SHARED_KEY,
        queryFn: () => request('/shared', sharedPlaceListSchema),
        select: (list) => list.places,
    });

/** The user's own star on a friend's place, as useSetFavorite does. */
export const useSetSharedFavorite = (id: string) => {
    const client = useQueryClient();
    const update = useUpdateCached<SharedPlaceList>(SHARED_KEY);
    const mark = (isFavorite: boolean) =>
        update((list) => ({
            places: list.places.map((place) =>
                place.id === id ? { ...place, isFavorite } : place,
            ),
        }));
    return useMutation({
        mutationFn: (isFavorite: boolean) =>
            requestNothing(`/shared/${id}/favorite`, {
                method: 'PUT',
                body: { isFavorite },
            }),
        onMutate: mark,
        onError: (_error, isFavorite) => mark(!isFavorite),
        onSettled: () => client.invalidateQueries({ queryKey: SHARED_KEY }),
    });
};

/**
 * Drops a removed place from the cached list, and its notification. Call it
 * after leaving the place's page, which would say it's not available.
 */
export const useForgetShared = () => {
    const client = useQueryClient();
    const update = useUpdateCached<SharedPlaceList>(SHARED_KEY);
    return async (id: string) => {
        void client.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });
        await update((list) => ({
            places: list.places.filter((place) => place.id !== id),
        }));
    };
};

/** Takes a friend's place out of what's shared with the user. */
export const useRemoveShared = (id: string) =>
    useMutation({
        mutationFn: () => requestNothing(`/shared/${id}`, { method: 'DELETE' }),
    });

const MESSAGES: Record<string, string> = {
    not_friends:
        'One of them is no longer your friend. The list is up to date now.',
    not_found: 'That place is no longer available.',
};

/** What a failed sharing request means to the person who made it. */
export const shareMessage = (error: Error): string => {
    const code = error instanceof RequestError ? error.code : '';
    return MESSAGES[code] ?? messageFor(code);
};

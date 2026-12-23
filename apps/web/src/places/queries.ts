import {
    type CreatePlace,
    type Place,
    type PlaceList,
    placeListSchema,
    placeSchema,
    PLAN_LIMITS,
} from '@wwt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request, RequestError } from '../api/request';
import { messageFor } from '../auth/messages';

// The signed-in user's places (DESIGN.md, Places and notes): one cached list,
// which every page and the map read, and each change updates.

const LIST_KEY = ['places'];

export const usePlaces = () =>
    useQuery({
        queryKey: LIST_KEY,
        queryFn: () => request('/places', placeListSchema),
        select: (list) => list.places,
    });

/** The fields a person fills in, which they may correct between tries. */
const editable = (place: Place | CreatePlace) => ({
    categoryId: place.categoryId,
    title: place.title,
    description: place.description,
    lat: place.lat,
    lng: place.lng,
    addressText: place.addressText,
    visitedOn: place.visitedOn,
});

/**
 * Saves a new place. When an earlier try was saved but its answer was lost,
 * the API answers with that first version; anything corrected since is then
 * sent as an edit, so it isn't dropped.
 */
const createPlace = async (place: CreatePlace): Promise<Place> => {
    const saved = await request('/places', placeSchema, {
        method: 'POST',
        body: place,
    });
    const wanted = editable(place);
    if (JSON.stringify(editable(saved)) === JSON.stringify(wanted)) {
        return saved;
    }
    return request(`/places/${place.id}`, placeSchema, {
        method: 'PATCH',
        body: wanted,
    });
};

export const useCreatePlace = () => {
    const client = useQueryClient();
    return useMutation({
        mutationFn: createPlace,
        onSuccess: async (created) => {
            // First stop any older answer on its way.
            await client.cancelQueries({ queryKey: LIST_KEY });
            client.setQueryData<PlaceList>(
                LIST_KEY,
                (list) =>
                    list && {
                        places: [
                            created,
                            // Already listed, if an earlier try was saved.
                            ...list.places.filter(
                                (place) => place.id !== created.id,
                            ),
                        ],
                    },
            );
        },
    });
};

const MESSAGES: Record<string, string> = {
    plan_limit: `The free plan includes ${PLAN_LIMITS.free.places} places, and you’ve used them all.`,
    category_not_found: 'That category no longer exists. Choose another.',
};

/** What a failed place request means to the person who made it. */
export const placeMessage = (error: Error): string => {
    const code = error instanceof RequestError ? error.code : '';
    return MESSAGES[code] ?? messageFor(code);
};

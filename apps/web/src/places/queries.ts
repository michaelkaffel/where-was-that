import {
    type CopySharedPlace,
    type CreatePlace,
    createPlaceSchema,
    type Place,
    type PlaceList,
    placeListSchema,
    placeSchema,
    PLAN_LIMITS,
} from '@wwt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type * as z from 'zod';
import { request, requestNothing, RequestError } from '../api/request';
import { useUpdateCached } from '../api/useUpdateCached';
import { messageFor } from '../auth/messages';
import type { Photo } from '../photos/compress';

// The signed-in user's places (DESIGN.md, Places and notes): one cached list,
// which every page and the map read, and each change updates.

const LIST_KEY = ['places'];

export const usePlaces = () =>
    useQuery({
        queryKey: LIST_KEY,
        queryFn: () => request('/places', placeListSchema),
        select: (list) => list.places,
    });

/** What a person fills in, and can change later. */
export const placeFieldsSchema = createPlaceSchema.pick({
    categoryId: true,
    title: true,
    description: true,
    lat: true,
    lng: true,
    addressText: true,
    visitedOn: true,
});

export type PlaceFields = z.output<typeof placeFieldsSchema>;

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
    const wanted = placeFieldsSchema.parse(place);
    const kept = placeFieldsSchema.parse(saved);
    // Both in the schema's key order.
    if (JSON.stringify(kept) === JSON.stringify(wanted)) return saved;
    return request(`/places/${place.id}`, placeSchema, {
        method: 'PATCH',
        body: wanted,
    });
};

/** Changes the cached list. */
const useUpdateList = () => {
    const update = useUpdateCached<PlaceList>(LIST_KEY);
    return (change: (places: Place[]) => Place[]) =>
        update((list) => ({ places: change(list.places) }));
};

export const useCreatePlace = () => {
    const updateList = useUpdateList();
    return useMutation({
        mutationFn: createPlace,
        onSuccess: (created) =>
            updateList((places) => [
                created,
                // Already listed, if an earlier try was saved.
                ...places.filter((place) => place.id !== created.id),
            ]),
    });
};

/** Saves a friend's place as one of the user's own. */
export const useCopyPlace = (sharedId: string) => {
    const updateList = useUpdateList();
    return useMutation({
        mutationFn: (copy: CopySharedPlace) =>
            request(`/shared/${sharedId}/copy`, placeSchema, {
                method: 'POST',
                body: copy,
            }),
        onSuccess: (created) =>
            updateList((places) => [
                created,
                ...places.filter((place) => place.id !== created.id),
            ]),
    });
};

export const useUpdatePlace = (id: string) => {
    const updateList = useUpdateList();
    return useMutation({
        mutationFn: (fields: PlaceFields) =>
            request(`/places/${id}`, placeSchema, {
                method: 'PATCH',
                body: fields,
            }),
        onSuccess: (updated) =>
            updateList((places) =>
                places.map((place) => (place.id === id ? updated : place)),
            ),
    });
};

/** Photos can take a while on a weak signal. */
const UPLOAD_TIMEOUT_MS = 60_000;

/** The place itself was saved, but the change to its photo wasn't. */
export class PhotoNotSaved extends Error {
    constructor(readonly reason: Error) {
        super(`Photo not saved: ${reason.message}`);
        this.name = 'PhotoNotSaved';
    }
}

const savePhoto = async (id: string, photo: Photo | null): Promise<Place> => {
    const path = `/places/${id}/photo`;
    if (photo === null) return request(path, placeSchema, { method: 'DELETE' });
    const body = new FormData();
    body.set('display', photo.display);
    body.set('thumbnail', photo.thumbnail);
    return request(path, placeSchema, {
        method: 'PUT',
        body,
        timeoutMs: UPLOAD_TIMEOUT_MS,
    });
};

/** Uploads a saved place's photo, or removes it with `null`. */
export const useSavePhoto = () => {
    const updateList = useUpdateList();
    return useMutation({
        mutationFn: async ({
            id,
            photo,
        }: {
            id: string;
            photo: Photo | null;
        }) => {
            try {
                return await savePhoto(id, photo);
            } catch (error) {
                throw new PhotoNotSaved(error as Error);
            }
        },
        onSuccess: (updated) =>
            updateList((places) =>
                places.map((place) =>
                    place.id === updated.id ? updated : place,
                ),
            ),
    });
};

/** Takes the place, so the page knows where to go once it's gone. */
export const useDeletePlace = () => {
    const updateList = useUpdateList();
    return useMutation({
        mutationFn: ({ id }: Place) =>
            requestNothing(`/places/${id}`, { method: 'DELETE' }),
        onSuccess: (_answer, { id }) =>
            updateList((places) => places.filter((place) => place.id !== id)),
    });
};

/** Stars or unstars at once, and puts it back if that fails. */
export const useSetFavorite = (id: string) => {
    const client = useQueryClient();
    const updateList = useUpdateList();
    const mark = (isFavorite: boolean) =>
        updateList((places) =>
            places.map((place) =>
                place.id === id ? { ...place, isFavorite } : place,
            ),
        );
    return useMutation({
        mutationFn: (isFavorite: boolean) =>
            requestNothing(`/places/${id}/favorite`, {
                method: 'PUT',
                body: { isFavorite },
            }),
        onMutate: mark,
        onError: (_error, isFavorite) => mark(!isFavorite),
        onSettled: () => client.invalidateQueries({ queryKey: LIST_KEY }),
    });
};

const MESSAGES: Record<string, string> = {
    plan_limit: `The free plan includes ${PLAN_LIMITS.free.places} places, and you’ve used them all.`,
    category_not_found: 'That category no longer exists. Choose another.',
    not_found: 'That place no longer exists.',
    invalid_photo: 'That photo can’t be used. Try another.',
    payload_too_large: 'That photo is too large. Try another.',
};

/** What a failed place request means to the person who made it. */
export const placeMessage = (error: Error): string => {
    if (error instanceof PhotoNotSaved) {
        return `The place is saved, but not the change to its photo. ${placeMessage(error.reason)}`;
    }
    const code = error instanceof RequestError ? error.code : '';
    return MESSAGES[code] ?? messageFor(code);
};

import {
    type CreateNote,
    type Note,
    type NoteList,
    noteListSchema,
    noteSchema,
} from '@wwt/shared';
import { useMutation, useQuery } from '@tanstack/react-query';
import { request, requestNothing, RequestError } from '../api/request';
import { useUpdateCached } from '../api/useUpdateCached';
import { messageFor } from '../auth/messages';

// A place's notes (DESIGN.md, Places and notes): one cached list for each
// place, the latest written first. The key isn't under the places' own, so
// changing a place never cancels or reloads its notes.

const listKey = (placeId: string) => ['notes', placeId];

export const useNotes = (placeId: string) =>
    useQuery({
        queryKey: listKey(placeId),
        queryFn: () => request(`/places/${placeId}/notes`, noteListSchema),
        select: (list) => list.notes,
    });

/** Changes the cached list. */
const useUpdateList = (placeId: string) => {
    const update = useUpdateCached<NoteList>(listKey(placeId));
    return (change: (notes: Note[]) => Note[]) =>
        update((list) => ({ notes: change(list.notes) }));
};

const editNote = (placeId: string, id: string, body: string) =>
    request(`/places/${placeId}/notes/${id}`, noteSchema, {
        method: 'PATCH',
        body: { body },
    });

export const useCreateNote = (placeId: string) => {
    const updateList = useUpdateList(placeId);
    return useMutation({
        mutationFn: async (note: CreateNote) => {
            const saved = await request(
                `/places/${placeId}/notes`,
                noteSchema,
                {
                    method: 'POST',
                    body: note,
                },
            );
            // An earlier try was saved but its answer was lost: send what
            // was corrected since, as useCreatePlace does.
            return saved.body === note.body
                ? saved
                : editNote(placeId, note.id, note.body);
        },
        onSuccess: (created) =>
            updateList((notes) => [
                created,
                ...notes.filter((note) => note.id !== created.id),
            ]),
    });
};

export const useUpdateNote = (placeId: string, id: string) => {
    const updateList = useUpdateList(placeId);
    return useMutation({
        mutationFn: (body: string) => editNote(placeId, id, body),
        onSuccess: (updated) =>
            updateList((notes) =>
                notes.map((note) => (note.id === id ? updated : note)),
            ),
    });
};

export const useDeleteNote = (placeId: string, id: string) => {
    const updateList = useUpdateList(placeId);
    return useMutation({
        mutationFn: () =>
            requestNothing(`/places/${placeId}/notes/${id}`, {
                method: 'DELETE',
            }),
        onSuccess: () =>
            updateList((notes) => notes.filter((note) => note.id !== id)),
    });
};

/** What a failed note request means to the person who made it. */
export const noteMessage = (error: Error): string => {
    const code = error instanceof RequestError ? error.code : '';
    return code === 'not_found'
        ? 'That note or its place no longer exists.'
        : messageFor(code);
};

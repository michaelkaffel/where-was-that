import * as z from 'zod';
import { idSchema, userIdSchema } from './ids';
import { timestampSchema } from './time';

export const noteBodySchema = z.string().trim().min(1).max(5000);

/** A note on a place, as the API returns it. Only the owner writes notes at launch. */
export const noteSchema = z.object({
    id: idSchema,
    placeId: idSchema,
    authorId: userIdSchema,
    body: noteBodySchema,
    /** When the device captured the note, which can be long before it synced. */
    capturedAt: timestampSchema,
    /** When the API received it. */
    createdAt: timestampSchema,
});

export type Note = z.infer<typeof noteSchema>;

/** Answer of `GET /places/:placeId/notes`, the latest written first. */
export const noteListSchema = z.object({ notes: z.array(noteSchema) });

export type NoteList = z.infer<typeof noteListSchema>;

/**
 * Body of `POST /places/:placeId/notes`. Like places, notes get their id on
 * the device and can be added offline; a note on a place saved offline syncs
 * after its place.
 */
export const createNoteSchema = z.object({
    id: idSchema,
    body: noteBodySchema,
    capturedAt: timestampSchema,
});

export type CreateNote = z.infer<typeof createNoteSchema>;

/** Body of `PATCH /places/:placeId/notes/:id`. Edits need a connection. */
export const updateNoteSchema = z.object({
    body: noteBodySchema,
});

export type UpdateNote = z.infer<typeof updateNoteSchema>;

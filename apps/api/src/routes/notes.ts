import {
    createNoteSchema,
    type Note,
    type NoteList,
    updateNoteSchema,
} from '@wwt/shared';
import { Hono } from 'hono';
import { isForeignKeyViolation, isUniqueViolation } from '../db/errors';
import {
    deleteNote,
    findNote,
    insertNote,
    listNotes,
    updateNote,
} from '../db/notes';
import { findPlace } from '../db/places';
import { idTaken, notFound } from '../http/failure';
import type { SignedIn } from '../http/require-user';
import { parseBody, pathId } from '../http/validate';

/**
 * /api/places/:placeId/notes, mounted by the places routes, behind their
 * requireUser. Only a place's owner reads or writes its notes for now
 * (DESIGN.md, Places and notes).
 */
const notes = new Hono<SignedIn>()
    // Every route here is about a place of the user's own.
    .use(async (c, next) => {
        const placeId = pathId(c.req.param('placeId'));
        const place = await findPlace(c.var.db, c.var.userId, placeId);
        if (place === undefined) throw notFound();
        return next();
    })
    .get('/', async (c) =>
        c.json<NoteList>({
            notes: await listNotes(c.var.db, pathId(c.req.param('placeId'))),
        }),
    )
    .post('/', async (c) => {
        const { db, userId } = c.var;
        const placeId = pathId(c.req.param('placeId'));
        const input = await parseBody(c, createNoteSchema);
        try {
            const note = await insertNote(db, userId, placeId, input);
            if (note === undefined) throw new Error('No note returned');
            return c.json<Note>(note, 201);
        } catch (error) {
            // The place was deleted since it was checked.
            if (isForeignKeyViolation(error)) throw notFound();
            if (!isUniqueViolation(error)) throw error;
            // A retried sync: answer with what was saved the first time.
            const saved = await findNote(db, userId, placeId, input.id);
            if (saved === undefined) throw idTaken();
            return c.json<Note>(saved);
        }
    })
    .patch('/:id', async (c) => {
        const placeId = pathId(c.req.param('placeId'));
        const id = pathId(c.req.param('id'));
        const { body } = await parseBody(c, updateNoteSchema);
        const note = await updateNote(
            c.var.db,
            c.var.userId,
            placeId,
            id,
            body,
        );
        if (note === undefined) throw notFound();
        return c.json<Note>(note);
    })
    .delete('/:id', async (c) => {
        const placeId = pathId(c.req.param('placeId'));
        const id = pathId(c.req.param('id'));
        if (!(await deleteNote(c.var.db, c.var.userId, placeId, id))) {
            throw notFound();
        }
        return c.body(null, 204);
    });

export default notes;

import type { CreateNote, Note } from '@wwt/shared';
import { and, desc, eq } from 'drizzle-orm';
import type { Db } from './index';
import { notes } from './schema';

// Note queries (DESIGN.md, Places and notes). Reading a place's notes needs
// access to the place, which the route checks first; changing one is only
// for its author.

const authored = (authorId: string, placeId: string, id: string) =>
    and(
        eq(notes.id, id),
        eq(notes.placeId, placeId),
        eq(notes.authorId, authorId),
    );

/** A place's notes, the latest written first. */
export const listNotes = (db: Db, placeId: string): Promise<Note[]> =>
    db
        .select()
        .from(notes)
        .where(eq(notes.placeId, placeId))
        .orderBy(desc(notes.capturedAt), desc(notes.id));

export const findNote = async (
    db: Db,
    authorId: string,
    placeId: string,
    id: string,
): Promise<Note | undefined> => {
    const [note] = await db
        .select()
        .from(notes)
        .where(authored(authorId, placeId, id));
    return note;
};

export const insertNote = async (
    db: Db,
    authorId: string,
    placeId: string,
    note: CreateNote,
): Promise<Note | undefined> => {
    const [inserted] = await db
        .insert(notes)
        .values({ ...note, placeId, authorId })
        .returning();
    return inserted;
};

export const updateNote = async (
    db: Db,
    authorId: string,
    placeId: string,
    id: string,
    body: string,
): Promise<Note | undefined> => {
    const [note] = await db
        .update(notes)
        .set({ body })
        .where(authored(authorId, placeId, id))
        .returning();
    return note;
};

/** Returns whether there was a note to delete. */
export const deleteNote = async (
    db: Db,
    authorId: string,
    placeId: string,
    id: string,
): Promise<boolean> => {
    const deleted = await db
        .delete(notes)
        .where(authored(authorId, placeId, id))
        .returning({ id: notes.id });
    return deleted.length > 0;
};

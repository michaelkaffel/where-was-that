import { newId } from '@wwt/shared';
import { useId, useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import styles from '../places/places.module.css';
import NoteForm from './NoteForm';
import NoteItem from './NoteItem';
import { useCreateNote, useNotes } from './queries';

/** A place's notes, the latest first, then a form to add one. */
const NotesSection = ({ placeId }: { placeId: string }) => {
    const headingId = useId();
    const { data: notes, isPending, refetch } = useNotes(placeId);
    const create = useCreateNote(placeId);
    // The next note's id: kept while retrying, so it can't be saved twice.
    const [nextId, setNextId] = useState(newId);

    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Notes</h2>
            {notes === undefined ? (
                isPending ? (
                    <p>Loading notes…</p>
                ) : (
                    <>
                        <Alert tone="error">Couldn’t load the notes.</Alert>
                        <div className={styles.actions}>
                            <Button inline onClick={() => void refetch()}>
                                Try again
                            </Button>
                        </div>
                    </>
                )
            ) : (
                notes.length > 0 && (
                    <ul className={styles.list} aria-label="Notes">
                        {notes.map((note) => (
                            <li key={note.id} className={styles.noteItem}>
                                <NoteItem note={note} />
                            </li>
                        ))}
                    </ul>
                )
            )}
            <NoteForm
                // A new id is a new, empty form.
                key={nextId}
                label="Add a note"
                submitText="Add note"
                onSubmit={async (body) => {
                    await create.mutateAsync({
                        id: nextId,
                        body,
                        capturedAt: new Date().toISOString(),
                    });
                    setNextId(newId());
                }}
            />
        </section>
    );
};

export default NotesSection;

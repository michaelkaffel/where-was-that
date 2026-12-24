import type { Note } from '@wwt/shared';
import { useState } from 'react';
import Button from '../components/Button';
import ConfirmDelete from '../components/ConfirmDelete';
import styles from '../places/places.module.css';
import NoteForm from './NoteForm';
import { noteMessage, useDeleteNote, useUpdateNote } from './queries';

const timeFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
});

const NoteItem = ({ note }: { note: Note }) => {
    const update = useUpdateNote(note.placeId, note.id);
    const remove = useDeleteNote(note.placeId, note.id);
    const [open, setOpen] = useState<'edit' | 'delete' | null>(null);

    if (open === 'edit') {
        return (
            <NoteForm
                label="Edit note"
                initialBody={note.body}
                submitText="Save note"
                onSubmit={async (body) => {
                    await update.mutateAsync(body);
                    setOpen(null);
                }}
                onCancel={() => setOpen(null)}
            />
        );
    }
    return (
        <>
            <p className={styles.text}>{note.body}</p>
            <p className={styles.note}>
                <time dateTime={note.capturedAt}>
                    {timeFormat.format(new Date(note.capturedAt))}
                </time>
            </p>
            {open === 'delete' ? (
                <ConfirmDelete
                    question="Delete this note? This can’t be undone."
                    confirmText="Delete note"
                    error={
                        remove.error === null ? null : noteMessage(remove.error)
                    }
                    busy={remove.isPending}
                    onConfirm={() => remove.mutate()}
                    onCancel={() => {
                        remove.reset();
                        setOpen(null);
                    }}
                />
            ) : (
                <div className={styles.actions}>
                    <Button
                        variant="secondary"
                        inline
                        aria-label="Edit note"
                        onClick={() => setOpen('edit')}
                    >
                        Edit
                    </Button>
                    <Button
                        variant="secondary"
                        inline
                        aria-label="Delete note…"
                        onClick={() => setOpen('delete')}
                    >
                        Delete…
                    </Button>
                </div>
            )}
        </>
    );
};

export default NoteItem;

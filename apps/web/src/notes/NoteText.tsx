import type { Note } from '@wwt/shared';
import styles from '../places/places.module.css';

const timeFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
});

/** What a note says, and when it was written. */
const NoteText = ({ note }: { note: Note }) => (
    <>
        <p className={styles.text}>{note.body}</p>
        <p className={styles.note}>
            <time dateTime={note.capturedAt}>
                {timeFormat.format(new Date(note.capturedAt))}
            </time>
        </p>
    </>
);

export default NoteText;

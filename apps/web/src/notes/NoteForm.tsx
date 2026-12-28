import { noteBodySchema } from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextAreaField from '../components/TextAreaField';
import styles from '../places/places.module.css';
import { noteMessage } from './queries';

type Props = {
    label: string;
    initialBody?: string;
    submitText: string;
    /** Saves the trimmed note; a rejection is explained in the form. */
    onSubmit: (body: string) => Promise<unknown>;
    onCancel?: () => void;
};

/** The one-field form that adds or edits a note. */
const NoteForm = ({
    label,
    initialBody = '',
    submitText,
    onSubmit,
    onCancel,
}: Props) => {
    const [body, setBody] = useState(initialBody);
    const [bodyError, setBodyError] = useState<string | undefined>();
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        const parsed = noteBodySchema.safeParse(body);
        setBodyError(parsed.success ? undefined : 'Use 1 to 5,000 characters.');
        if (!parsed.success) return;
        setBusy(true);
        try {
            await onSubmit(parsed.data);
        } catch (failure) {
            setError(noteMessage(failure as Error));
        }
        setBusy(false);
    };

    return (
        <form
            className={styles.form}
            noValidate
            onSubmit={(event) => void submit(event)}
        >
            {error !== null && <Alert tone="error">{error}</Alert>}
            <TextAreaField
                label={label}
                required
                maxLength={5000}
                rows={onCancel === undefined ? 2 : 5}
                // Opened by an Edit button, which it replaces.
                autoFocus={onCancel !== undefined}
                value={body}
                error={bodyError}
                onChange={(event) => setBody(event.target.value)}
            />
            <div className={styles.actions}>
                <Button type="submit" inline busy={busy} busyText="Saving…">
                    {submitText}
                </Button>
                {onCancel !== undefined && (
                    <Button variant="secondary" inline onClick={onCancel}>
                        Cancel
                    </Button>
                )}
            </div>
        </form>
    );
};

export default NoteForm;

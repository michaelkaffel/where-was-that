import { type CategoryColor, categoryNameSchema } from '@wwt/shared';
import { type SubmitEvent, useState } from 'react';
import Alert from '../components/Alert';
import Button from '../components/Button';
import TextField from '../components/TextField';
import styles from './categories.module.css';
import ColorPicker from './ColorPicker';
import { categoryMessage } from './queries';

type Props = {
    label: string;
    initialName?: string;
    initialColor: CategoryColor;
    submitText: string;
    busyText: string;
    /** Saves the trimmed name and color; a rejection is explained here. */
    onSubmit: (category: {
        name: string;
        color: CategoryColor;
    }) => Promise<unknown>;
    onCancel: () => void;
};

/** The form that adds or edits a category: its name and map color. */
const CategoryForm = ({
    label,
    initialName = '',
    initialColor,
    submitText,
    busyText,
    onSubmit,
    onCancel,
}: Props) => {
    const [name, setName] = useState(initialName);
    const [color, setColor] = useState(initialColor);
    const [nameError, setNameError] = useState<string | undefined>();
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    const submit = async (event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        setError(null);
        const parsed = categoryNameSchema.safeParse(name);
        setNameError(parsed.success ? undefined : 'Use 1 to 40 characters.');
        if (!parsed.success) return;
        setBusy(true);
        try {
            await onSubmit({ name: parsed.data, color });
        } catch (failure) {
            setError(categoryMessage(failure as Error));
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
            <TextField
                label={label}
                autoFocus
                autoComplete="off"
                required
                maxLength={40}
                value={name}
                error={nameError}
                onChange={(event) => setName(event.target.value)}
            />
            <ColorPicker value={color} onChange={setColor} />
            <div className={styles.actions}>
                <Button type="submit" inline busy={busy} busyText={busyText}>
                    {submitText}
                </Button>
                <Button variant="secondary" inline onClick={onCancel}>
                    Cancel
                </Button>
            </div>
        </form>
    );
};

export default CategoryForm;

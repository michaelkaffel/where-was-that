import Alert from './Alert';
import Button from './Button';
import styles from './ConfirmDelete.module.css';

type Props = {
    question: string;
    confirmText: string;
    error: string | null;
    busy: boolean;
    onConfirm: () => void;
    onCancel: () => void;
};

/** Asks before deleting something for good. */
const ConfirmDelete = ({
    question,
    confirmText,
    error,
    busy,
    onConfirm,
    onCancel,
}: Props) => (
    <div className={styles.confirm}>
        {error !== null && <Alert tone="error">{error}</Alert>}
        <p>{question}</p>
        <div className={styles.actions}>
            <Button
                variant="danger"
                inline
                busy={busy}
                busyText="Deleting…"
                onClick={onConfirm}
            >
                {confirmText}
            </Button>
            {/* Focused, since the button that opened this is gone. */}
            <Button variant="secondary" inline autoFocus onClick={onCancel}>
                Cancel
            </Button>
        </div>
    </div>
);

export default ConfirmDelete;

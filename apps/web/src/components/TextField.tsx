import { type InputHTMLAttributes, type ReactNode, useId } from 'react';
import styles from './TextField.module.css';

type Props = InputHTMLAttributes<HTMLInputElement> & {
    label: string;
    /** Shown under the field, and read with it by screen readers. */
    hint?: string;
    /** Replaces the hint, marks the field invalid and is announced. */
    error?: string;
    /** Placed at the end of the label row, such as a "Forgot password?" link. */
    labelAside?: ReactNode;
};

const TextField = ({ label, hint, error, labelAside, ...input }: Props) => {
    const id = useId();
    const noteId = `${id}-note`;
    const note = error ?? hint;
    return (
        <div className={styles.field}>
            <div className={styles.labelRow}>
                <label htmlFor={id} className={styles.label}>
                    {label}
                </label>
                {labelAside}
            </div>
            <input
                id={id}
                className={styles.input}
                aria-invalid={error === undefined ? undefined : true}
                aria-describedby={note === undefined ? undefined : noteId}
                {...input}
            />
            {note !== undefined && (
                <p
                    id={noteId}
                    className={error === undefined ? styles.hint : styles.error}
                >
                    {note}
                </p>
            )}
        </div>
    );
};

export default TextField;

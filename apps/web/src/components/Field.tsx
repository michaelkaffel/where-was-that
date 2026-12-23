import { type ReactNode, useId } from 'react';
import styles from './Field.module.css';

/** What every kind of field takes, whatever its control. */
export type FieldProps = {
    label: string;
    /** Shown under the field, and read with it by screen readers. */
    hint?: string;
    /** Replaces the hint and marks the field invalid. */
    error?: string;
    /** Placed at the end of the label row, such as a "Forgot password?" link. */
    labelAside?: ReactNode;
};

/** Ties the control to its label and note. */
type ControlProps = {
    id: string;
    'aria-invalid': true | undefined;
    'aria-describedby': string | undefined;
};

type Props = FieldProps & { children: (control: ControlProps) => ReactNode };

/** The label, control and note of one form field. */
const Field = ({ label, hint, error, labelAside, children }: Props) => {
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
            {children({
                id,
                'aria-invalid': error === undefined ? undefined : true,
                'aria-describedby': note === undefined ? undefined : noteId,
            })}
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

export default Field;

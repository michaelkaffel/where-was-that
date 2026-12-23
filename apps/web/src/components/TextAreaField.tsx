import type { TextareaHTMLAttributes } from 'react';
import Field, { type FieldProps } from './Field';
import styles from './Field.module.css';

type Props = TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps;

const TextAreaField = ({
    label,
    hint,
    error,
    labelAside,
    ...textarea
}: Props) => (
    <Field label={label} hint={hint} error={error} labelAside={labelAside}>
        {(control) => (
            <textarea {...control} className={styles.textArea} {...textarea} />
        )}
    </Field>
);

export default TextAreaField;

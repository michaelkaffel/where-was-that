import type { InputHTMLAttributes } from 'react';
import Field, { type FieldProps } from './Field';
import styles from './Field.module.css';

type Props = InputHTMLAttributes<HTMLInputElement> & FieldProps;

const TextField = ({ label, hint, error, labelAside, ...input }: Props) => (
    <Field label={label} hint={hint} error={error} labelAside={labelAside}>
        {(control) => (
            <input {...control} className={styles.input} {...input} />
        )}
    </Field>
);

export default TextField;

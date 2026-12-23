import type { SelectHTMLAttributes } from 'react';
import Field, { type FieldProps } from './Field';
import styles from './Field.module.css';

type Props = SelectHTMLAttributes<HTMLSelectElement> & FieldProps;

const SelectField = ({ label, hint, error, labelAside, ...select }: Props) => (
    <Field label={label} hint={hint} error={error} labelAside={labelAside}>
        {(control) => (
            <select {...control} className={styles.select} {...select} />
        )}
    </Field>
);

export default SelectField;

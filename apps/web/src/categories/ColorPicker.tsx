import { CATEGORY_COLORS, type CategoryColor } from '@wwt/shared';
import { useId } from 'react';
import styles from './categories.module.css';
import { categoryColor } from './color';

type Props = {
    value: CategoryColor;
    onChange: (color: CategoryColor) => void;
};

const nameOf = (color: CategoryColor) =>
    `${color.charAt(0).toUpperCase()}${color.slice(1)}`;

/** A category's map color: one radio button per color, each named. */
const ColorPicker = ({ value, onChange }: Props) => {
    const name = useId();
    return (
        <fieldset className={styles.colors}>
            <legend className={styles.colorsLegend}>
                Map color: {nameOf(value)}
            </legend>
            {CATEGORY_COLORS.map((color) => (
                <input
                    key={color}
                    type="radio"
                    name={name}
                    className={styles.swatch}
                    style={{ backgroundColor: categoryColor(color) }}
                    aria-label={nameOf(color)}
                    title={nameOf(color)}
                    checked={color === value}
                    onChange={() => onChange(color)}
                />
            ))}
        </fieldset>
    );
};

export default ColorPicker;

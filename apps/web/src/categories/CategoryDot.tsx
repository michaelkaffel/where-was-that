import type { CategoryColor } from '@wwt/shared';
import styles from './categories.module.css';
import { categoryColor } from './color';

/** A category's map color, beside its name: the map's legend. */
const CategoryDot = ({
    color,
    hollow = false,
}: {
    color: CategoryColor;
    /** Only its ring, for a category that's turned off. */
    hollow?: boolean;
}) => (
    <span
        aria-hidden="true"
        className={styles.dot}
        style={hollow ? undefined : { background: categoryColor(color) }}
    />
);

export default CategoryDot;

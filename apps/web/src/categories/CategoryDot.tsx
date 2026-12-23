import type { CategoryColor } from '@wwt/shared';
import styles from './categories.module.css';
import { categoryColor } from './color';

/** A category's map color, beside its name: the map's legend. */
const CategoryDot = ({ color }: { color: CategoryColor }) => (
    <span
        aria-hidden="true"
        className={styles.dot}
        style={{ background: categoryColor(color) }}
    />
);

export default CategoryDot;

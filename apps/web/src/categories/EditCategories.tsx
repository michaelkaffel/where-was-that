import type { Category } from '@wwt/shared';
import styles from './categories.module.css';
import CategoryActions from './CategoryActions';
import CategoryDot from './CategoryDot';

/** Each category, to rename, recolor or delete. */
const EditCategories = ({ categories }: { categories: Category[] }) => (
    <ul aria-label="Edit your categories" className={styles.editList}>
        {categories.map((category) => (
            <li key={category.id} className={styles.editRow}>
                <span className={styles.editName}>
                    <CategoryDot color={category.color} />
                    {category.name}
                </span>
                <CategoryActions category={category} />
            </li>
        ))}
    </ul>
);

export default EditCategories;

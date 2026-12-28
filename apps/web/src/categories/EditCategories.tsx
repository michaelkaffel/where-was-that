import type { Category } from '@wwt/shared';
import styles from './categories.module.css';
import CategoryActions from './CategoryActions';
import CategoryDot from './CategoryDot';
import { useDeleteCategory } from './queries';

const Row = ({ category }: { category: Category }) => {
    const remove = useDeleteCategory(category.id);
    return (
        <li className={styles.editRow}>
            <span className={styles.editName}>
                <CategoryDot color={category.color} />
                {category.name}
            </span>
            <CategoryActions category={category} remove={remove} named />
        </li>
    );
};

/** Each category, to rename, recolor or delete. */
const EditCategories = ({ categories }: { categories: Category[] }) => (
    <ul aria-label="Edit your categories" className={styles.editList}>
        {categories.map((category) => (
            <Row key={category.id} category={category} />
        ))}
    </ul>
);

export default EditCategories;

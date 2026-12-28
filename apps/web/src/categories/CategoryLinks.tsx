import { nextCategoryColor } from '@wwt/shared';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import CategoriesError from './CategoriesError';
import styles from './categories.module.css';
import CategoryDot from './CategoryDot';
import CategoryForm from './CategoryForm';
import { useCategories, useCreateCategory } from './queries';

/** Links to each of the user's category pages, and a form to add one. */
const CategoryLinks = () => {
    const headingId = useId();
    const { data: categories, isPending, refetch } = useCategories();
    const create = useCreateCategory();
    const [adding, setAdding] = useState(false);

    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId} className={styles.heading}>
                Your categories
            </h2>
            {categories === undefined ? (
                isPending ? (
                    <p>Loading your categories…</p>
                ) : (
                    <CategoriesError onRetry={() => void refetch()} />
                )
            ) : (
                <>
                    <ul className={styles.chips}>
                        {categories.map((category) => (
                            <li key={category.id}>
                                <Link
                                    to={`/categories/${category.id}`}
                                    className={styles.link}
                                >
                                    <CategoryDot color={category.color} />
                                    {category.name}
                                </Link>
                            </li>
                        ))}
                        {!adding && (
                            <li>
                                <button
                                    type="button"
                                    onClick={() => setAdding(true)}
                                    className={styles.link}
                                >
                                    <span aria-hidden="true">+</span>
                                    New category
                                </button>
                            </li>
                        )}
                    </ul>
                    {adding && (
                        <CategoryForm
                            label="New category"
                            initialColor={nextCategoryColor(
                                categories.map(({ color }) => color),
                            )}
                            submitText="Add category"
                            busyText="Adding…"
                            onSubmit={async (category) => {
                                await create.mutateAsync(category);
                                setAdding(false);
                            }}
                            onCancel={() => setAdding(false)}
                        />
                    )}
                </>
            )}
        </section>
    );
};

export default CategoryLinks;

import { useId, useState } from 'react';
import { Link } from 'react-router';
import Button from '../components/Button';
import CategoriesError from './CategoriesError';
import styles from './categories.module.css';
import CategoryNameForm from './CategoryNameForm';
import { useCategories, useCreateCategory } from './queries';

/** Links to each of the user's category pages, and a form to add one. */
const CategoryLinks = () => {
    const headingId = useId();
    const { data: categories, isPending, refetch } = useCategories();
    const create = useCreateCategory();
    const [adding, setAdding] = useState(false);

    return (
        <section aria-labelledby={headingId} className={styles.section}>
            <h2 id={headingId}>Your categories</h2>
            {categories === undefined ? (
                isPending ? (
                    <p>Loading your categories…</p>
                ) : (
                    <CategoriesError onRetry={() => void refetch()} />
                )
            ) : (
                <>
                    <ul className={styles.list}>
                        {categories.map((category) => (
                            <li key={category.id}>
                                <Link
                                    to={`/categories/${category.id}`}
                                    className={styles.link}
                                >
                                    {category.name}
                                </Link>
                            </li>
                        ))}
                    </ul>
                    {adding ? (
                        <CategoryNameForm
                            label="New category"
                            submitText="Add category"
                            busyText="Adding…"
                            onSubmit={async (name) => {
                                await create.mutateAsync(name);
                                setAdding(false);
                            }}
                            onCancel={() => setAdding(false)}
                        />
                    ) : (
                        <div className={styles.actions}>
                            <Button
                                variant="secondary"
                                inline
                                onClick={() => setAdding(true)}
                            >
                                New category
                            </Button>
                        </div>
                    )}
                </>
            )}
        </section>
    );
};

export default CategoryLinks;

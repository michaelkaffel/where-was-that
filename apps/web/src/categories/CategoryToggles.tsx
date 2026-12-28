import { nextCategoryColor } from '@wwt/shared';
import { useId, useState } from 'react';
import CategoriesError from './CategoriesError';
import styles from './categories.module.css';
import CategoryDot from './CategoryDot';
import CategoryForm from './CategoryForm';
import EditCategories from './EditCategories';
import { useCategories, useCreateCategory } from './queries';
import { useCategoryFilter } from './useCategoryFilter';

/**
 * Turns each category's places on and off, or all of them at once, and adds
 * and edits the categories (DESIGN.md, Dashboard).
 */
const CategoryToggles = () => {
    const headingId = useId();
    const { data: categories, isPending, refetch } = useCategories();
    const { off, toggle, toggleAll } = useCategoryFilter();
    const create = useCreateCategory();
    const [open, setOpen] = useState<'new' | 'edit' | null>(null);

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
                    <ul aria-label="Categories shown" className={styles.chips}>
                        <li>
                            <button
                                type="button"
                                aria-label="All categories"
                                aria-pressed={
                                    off.size === 0
                                        ? true
                                        : off.size === categories.length
                                          ? false
                                          : 'mixed'
                                }
                                onClick={toggleAll}
                                className={styles.chip}
                            >
                                All
                            </button>
                        </li>
                        {categories.map(({ id, name, color }) => (
                            <li key={id}>
                                <button
                                    type="button"
                                    aria-pressed={!off.has(id)}
                                    onClick={() => toggle(id)}
                                    className={styles.chip}
                                >
                                    <CategoryDot
                                        color={color}
                                        hollow={off.has(id)}
                                    />
                                    {name}
                                </button>
                            </li>
                        ))}
                    </ul>
                    <div className={styles.manage}>
                        <button
                            type="button"
                            aria-expanded={open === 'new'}
                            onClick={() =>
                                setOpen(open === 'new' ? null : 'new')
                            }
                        >
                            New category
                        </button>
                        <button
                            type="button"
                            aria-expanded={open === 'edit'}
                            onClick={() =>
                                setOpen(open === 'edit' ? null : 'edit')
                            }
                        >
                            {open === 'edit'
                                ? 'Done editing'
                                : 'Edit categories'}
                        </button>
                    </div>
                    {open === 'new' && (
                        <CategoryForm
                            label="New category’s name"
                            initialColor={nextCategoryColor(
                                categories.map(({ color }) => color),
                            )}
                            submitText="Add category"
                            busyText="Adding…"
                            onSubmit={async (category) => {
                                await create.mutateAsync(category);
                                setOpen(null);
                            }}
                            onCancel={() => setOpen(null)}
                        />
                    )}
                    {open === 'edit' && (
                        <EditCategories categories={categories} />
                    )}
                </>
            )}
        </section>
    );
};

export default CategoryToggles;

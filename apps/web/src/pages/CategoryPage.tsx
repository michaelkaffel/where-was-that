import type { Category } from '@wwt/shared';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router';
import { useSession } from '../auth/session-context';
import SignInGate from '../auth/SignInGate';
import CategoriesError from '../categories/CategoriesError';
import styles from '../categories/categories.module.css';
import CategoryForm from '../categories/CategoryForm';
import {
    categoryMessage,
    useCategories,
    useDeleteCategory,
    useUpdateCategory,
} from '../categories/queries';
import Button from '../components/Button';
import ButtonLink from '../components/ButtonLink';
import ConfirmDelete from '../components/ConfirmDelete';
import PageLayout from '../components/PageLayout';
import CategoryPlaces from '../places/CategoryPlaces';
import { addPlacePath } from '../places/paths';

/** Edit, and for a category the user added, delete after confirming. */
const CategoryActions = ({
    category,
    remove,
}: {
    category: Category;
    remove: ReturnType<typeof useDeleteCategory>;
}) => {
    const update = useUpdateCategory(category.id);
    const [open, setOpen] = useState<'edit' | 'delete' | null>(null);

    if (open === 'edit') {
        return (
            <CategoryForm
                label="Category name"
                initialName={category.name}
                initialColor={category.color}
                submitText="Save category"
                busyText="Saving…"
                onSubmit={async (changes) => {
                    await update.mutateAsync(changes);
                    setOpen(null);
                }}
                onCancel={() => setOpen(null)}
            />
        );
    }
    if (open === 'delete') {
        return (
            <ConfirmDelete
                question={`Delete “${category.name}”? This can’t be undone.`}
                confirmText="Delete category"
                error={
                    remove.error === null ? null : categoryMessage(remove.error)
                }
                busy={remove.isPending}
                onConfirm={() => remove.mutate()}
                onCancel={() => {
                    remove.reset();
                    setOpen(null);
                }}
            />
        );
    }
    return (
        <div className={styles.actions}>
            <Button variant="secondary" inline onClick={() => setOpen('edit')}>
                Edit
            </Button>
            {!category.isDefault && (
                <Button
                    variant="secondary"
                    inline
                    onClick={() => setOpen('delete')}
                >
                    Delete…
                </Button>
            )}
        </div>
    );
};

const CategoryView = ({ id }: { id: string }) => {
    const { data: categories, isPending, refetch } = useCategories();
    const remove = useDeleteCategory(id);

    if (remove.isSuccess) return <Navigate to="/" replace />;
    if (categories === undefined) {
        return (
            <PageLayout title="Category">
                {isPending ? (
                    <p>Loading…</p>
                ) : (
                    <CategoriesError onRetry={() => void refetch()} />
                )}
            </PageLayout>
        );
    }
    const category = categories.find((each) => each.id === id);
    if (category === undefined) {
        // Just deleted here: the page is about to leave.
        if (remove.isPending) return null;
        return (
            <PageLayout title="Category not found">
                <p>
                    It may have been deleted. <Link to="/">Go home</Link>
                </p>
            </PageLayout>
        );
    }
    return (
        <PageLayout title={category.name}>
            <CategoryPlaces categoryId={category.id} />
            <div className={styles.actions}>
                <ButtonLink to={addPlacePath(category.id)}>
                    Add a place
                </ButtonLink>
            </div>
            <CategoryActions category={category} remove={remove} />
        </PageLayout>
    );
};

/**
 * One category's page (DESIGN.md, Custom categories). The address holds the
 * id, so a rename never breaks a link.
 */
const CategoryPage = () => {
    const { user } = useSession();
    const { id = '' } = useParams();
    if (user === null) return <SignInGate title="Category" />;
    // Keyed, so an open form never carries over to another category.
    return <CategoryView key={id} id={id} />;
};

export default CategoryPage;

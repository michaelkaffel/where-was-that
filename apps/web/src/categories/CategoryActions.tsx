import type { Category } from '@wwt/shared';
import { useState } from 'react';
import Button from '../components/Button';
import ConfirmDelete from '../components/ConfirmDelete';
import styles from './categories.module.css';
import CategoryForm from './CategoryForm';
import {
    categoryMessage,
    type useDeleteCategory,
    useUpdateCategory,
} from './queries';

type Props = {
    category: Category;
    remove: ReturnType<typeof useDeleteCategory>;
    /** In a list, where each button has to say which category it's for. */
    named?: boolean;
};

/** Edit, and for a category the user added, delete after confirming. */
const CategoryActions = ({ category, remove, named = false }: Props) => {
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
            <Button
                variant="secondary"
                inline
                aria-label={named ? `Edit ${category.name}` : undefined}
                onClick={() => setOpen('edit')}
            >
                Edit
            </Button>
            {!category.isDefault && (
                <Button
                    variant="secondary"
                    inline
                    aria-label={named ? `Delete ${category.name}…` : undefined}
                    onClick={() => setOpen('delete')}
                >
                    Delete…
                </Button>
            )}
        </div>
    );
};

export default CategoryActions;

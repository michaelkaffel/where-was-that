import {
    type CreateCategory,
    type UpdateCategory,
    type Category,
    type CategoryList,
    categoryListSchema,
    categorySchema,
    PLAN_LIMITS,
} from '@wwt/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { request, requestNothing, RequestError } from '../api/request';
import { messageFor } from '../auth/messages';

// The signed-in user's categories (DESIGN.md, Custom categories): one cached
// list, which every page reads and each change updates from the API's answer.

const LIST_KEY = ['categories'];

export const useCategories = () =>
    useQuery({
        queryKey: LIST_KEY,
        queryFn: () => request('/categories', categoryListSchema),
        select: (list) => list.categories,
    });

/** Changes the cached list, first stopping any older answer on its way. */
const useUpdateList = () => {
    const client = useQueryClient();
    return async (change: (categories: Category[]) => Category[]) => {
        await client.cancelQueries({ queryKey: LIST_KEY });
        client.setQueryData<CategoryList>(
            LIST_KEY,
            (list) => list && { categories: change(list.categories) },
        );
    };
};

export const useCreateCategory = () => {
    const updateList = useUpdateList();
    return useMutation({
        mutationFn: (category: CreateCategory) =>
            request('/categories', categorySchema, {
                method: 'POST',
                body: category,
            }),
        onSuccess: (created) =>
            updateList((categories) => [...categories, created]),
    });
};

export const useUpdateCategory = (id: string) => {
    const updateList = useUpdateList();
    return useMutation({
        mutationFn: (changes: UpdateCategory) =>
            request(`/categories/${id}`, categorySchema, {
                method: 'PATCH',
                body: changes,
            }),
        onSuccess: (updated) =>
            updateList((categories) =>
                categories.map((category) =>
                    category.id === id ? updated : category,
                ),
            ),
    });
};

export const useDeleteCategory = (id: string) => {
    const updateList = useUpdateList();
    return useMutation({
        mutationFn: () =>
            requestNothing(`/categories/${id}`, { method: 'DELETE' }),
        onSuccess: () =>
            updateList((categories) =>
                categories.filter((category) => category.id !== id),
            ),
    });
};

const MESSAGES: Record<string, string> = {
    category_name_taken: 'You already have a category with that name.',
    category_not_empty:
        'This category still has places. Move or delete them first.',
    plan_limit: `The free plan includes ${PLAN_LIMITS.free.customCategories} categories of your own. Rename one, or delete an empty one, to make room.`,
    not_found: 'That category no longer exists.',
};

/** What a failed category request means to the person who made it. */
export const categoryMessage = (error: Error): string => {
    const code = error instanceof RequestError ? error.code : '';
    return MESSAGES[code] ?? messageFor(code);
};

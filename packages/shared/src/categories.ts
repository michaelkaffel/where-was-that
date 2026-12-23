import * as z from 'zod';
import { idSchema } from './ids';
import { timestampSchema } from './time';

// Categories group a user's places, one page each (DESIGN.md, Custom
// categories). Names are unique per user regardless of case; the database
// enforces that, since only it sees the user's other categories.

/** Created for every user at signup, in this order. Renamable, never deletable. */
export const DEFAULT_CATEGORY_NAMES = [
    'Campsites',
    'Hikes',
    'Overlooks',
] as const;

export const categoryNameSchema = z.string().trim().min(1).max(40);

/** A category as the API returns it. Only its owner ever sees it. */
export const categorySchema = z.object({
    id: idSchema,
    name: categoryNameSchema,
    isDefault: z.boolean(),
    sortOrder: z.int().nonnegative(),
    createdAt: timestampSchema,
});

export type Category = z.infer<typeof categorySchema>;

/** Answer of `GET /categories`: all of the user's, in display order. */
export const categoryListSchema = z.object({
    categories: z.array(categorySchema),
});

export type CategoryList = z.infer<typeof categoryListSchema>;

/** Body of `POST /categories`. The API makes the id: categories need a connection. */
export const createCategorySchema = z.object({
    name: categoryNameSchema,
});

export type CreateCategory = z.infer<typeof createCategorySchema>;

/** Body of `PATCH /categories/:id`: a rename. */
export const updateCategorySchema = z.object({
    name: categoryNameSchema,
});

export type UpdateCategory = z.infer<typeof updateCategorySchema>;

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

/**
 * The colors a category can have on the map, most distinct first, which is
 * the order they're given out in. The first three are the defaults' (v1's).
 * A name is stored, not a shade, so the web app's tokens can change without
 * touching anyone's data. Never remove a name: rows hold it.
 */
export const CATEGORY_COLORS = [
    'orange',
    'green',
    'blue',
    'aqua',
    'yellow',
    'navy',
    'lavender',
    'brown',
    'teal',
    'maroon',
    'purple',
    'sand',
    'amber',
    'charcoal',
    'pink',
    'olive',
] as const;

export const categoryColorSchema = z.enum(CATEGORY_COLORS);

export type CategoryColor = z.infer<typeof categoryColorSchema>;

/**
 * The color for one more category: the first that `used` doesn't have. Once
 * all are taken, the least used, so repeats are spread evenly.
 */
export const nextCategoryColor = (
    used: readonly CategoryColor[],
): CategoryColor => {
    const uses = (color: CategoryColor) =>
        used.filter((each) => each === color).length;
    return CATEGORY_COLORS.reduce((best, color) =>
        uses(color) < uses(best) ? color : best,
    );
};

export const categoryNameSchema = z.string().trim().min(1).max(40);

/** A category as the API returns it. Only its owner ever sees it. */
export const categorySchema = z.object({
    id: idSchema,
    name: categoryNameSchema,
    /** Chosen by the user, or given by the API when they don't. */
    color: categoryColorSchema,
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
    /** Left out, the API gives the next unused one. */
    color: categoryColorSchema.optional(),
});

export type CreateCategory = z.infer<typeof createCategorySchema>;

/** Body of `PATCH /categories/:id`: a new name, color or both. */
export const updateCategorySchema = z
    .object({ name: categoryNameSchema, color: categoryColorSchema })
    .partial()
    .refine((update) => Object.keys(update).length > 0, {
        message: 'Nothing to update',
    });

export type UpdateCategory = z.infer<typeof updateCategorySchema>;

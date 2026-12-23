import {
    type CreateCategory,
    type UpdateCategory,
    type Category,
    DEFAULT_CATEGORY_NAMES,
    newId,
    nextCategoryColor,
    CATEGORY_COLORS,
} from '@wwt/shared';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { Db } from './index';
import { categories } from './schema';

// Category queries (DESIGN.md, Custom categories). Every one filters by
// owner: D1 has no row-level security, so this is the access check.

/** The columns the API returns: the shared Category, without the owner. */
const columns = {
    id: categories.id,
    name: categories.name,
    color: categories.color,
    isDefault: categories.isDefault,
    sortOrder: categories.sortOrder,
    createdAt: categories.createdAt,
};

const owned = (ownerId: string, id: string) =>
    and(eq(categories.ownerId, ownerId), eq(categories.id, id));

/**
 * Creates Campsites, Hikes and Overlooks for a user who has no defaults yet.
 * Safe to run twice at once: a name that's already there is skipped.
 */
export const addDefaultCategories = async (
    db: Db,
    ownerId: string,
): Promise<void> => {
    await db
        .insert(categories)
        .values(
            DEFAULT_CATEGORY_NAMES.map((name, sortOrder) => ({
                id: newId(),
                ownerId,
                name,
                color: CATEGORY_COLORS[sortOrder],
                isDefault: true,
                sortOrder,
            })),
        )
        .onConflictDoNothing();
};

/**
 * All of a user's categories, in display order. Defaults can't be deleted, so
 * a user without any never got them (an account from before they existed, or a
 * failed write at sign-up), and gets them now.
 */
export const listCategories = async (
    db: Db,
    ownerId: string,
): Promise<Category[]> => {
    const read = () =>
        db
            .select(columns)
            .from(categories)
            .where(eq(categories.ownerId, ownerId))
            .orderBy(asc(categories.sortOrder), asc(categories.id));
    const found = await read();
    if (found.some((category) => category.isDefault)) return found;
    await addDefaultCategories(db, ownerId);
    return read();
};

export const findCategory = async (
    db: Db,
    ownerId: string,
    id: string,
): Promise<Category | undefined> => {
    const [category] = await db
        .select(columns)
        .from(categories)
        .where(owned(ownerId, id));
    return category;
};

/** Adds a custom category after the user's others, in an unused color unless one is chosen. */
export const insertCategory = async (
    db: Db,
    ownerId: string,
    { name, color }: CreateCategory,
): Promise<Category | undefined> => {
    const used = await db
        .select({ color: categories.color })
        .from(categories)
        .where(eq(categories.ownerId, ownerId));
    const [category] = await db
        .insert(categories)
        .values({
            id: newId(),
            ownerId,
            name,
            color: color ?? nextCategoryColor(used.map((each) => each.color)),
            sortOrder: sql`(select coalesce(max(${categories.sortOrder}), -1) + 1 from ${categories} where ${categories.ownerId} = ${ownerId})`,
        })
        .returning(columns);
    return category;
};

export const updateCategory = async (
    db: Db,
    ownerId: string,
    id: string,
    changes: UpdateCategory,
): Promise<Category | undefined> => {
    const [category] = await db
        .update(categories)
        .set(changes)
        .where(owned(ownerId, id))
        .returning(columns);
    return category;
};

/** Deletes a custom category; the database refuses while it has places. */
export const deleteCategory = async (
    db: Db,
    ownerId: string,
    id: string,
): Promise<void> => {
    await db
        .delete(categories)
        .where(and(owned(ownerId, id), eq(categories.isDefault, false)));
};

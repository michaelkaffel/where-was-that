import {
    type Category,
    type CategoryList,
    createCategorySchema,
    updateCategorySchema,
} from '@wwt/shared';
import { Hono } from 'hono';
import {
    deleteCategory,
    findCategory,
    insertCategory,
    listCategories,
    renameCategory,
} from '../db/categories';
import { isForeignKeyViolation, isUniqueViolation } from '../db/errors';
import { ApiFailure, notFound } from '../http/failure';
import { requireUser, type SignedIn } from '../http/require-user';
import { parseBody, pathId } from '../http/validate';
import { requireCanAdd } from '../plans/require-can-add';

/** Runs a write that sets a name; one the user already has is a 409. */
const withFreeName = async (
    write: Promise<Category | undefined>,
): Promise<Category | undefined> => {
    try {
        return await write;
    } catch (error) {
        if (!isUniqueViolation(error)) throw error;
        throw new ApiFailure(
            409,
            'category_name_taken',
            'You already have a category with that name',
        );
    }
};

/** /api/categories: the signed-in user's own (DESIGN.md, Custom categories). */
const categories = new Hono<SignedIn>()
    .use(requireUser())
    .get('/', async (c) =>
        c.json<CategoryList>({
            categories: await listCategories(c.var.db, c.var.userId),
        }),
    )
    .post('/', async (c) => {
        const { db, userId } = c.var;
        const { name } = await parseBody(c, createCategorySchema);
        await requireCanAdd(db, userId, 'customCategories');
        const category = await withFreeName(insertCategory(db, userId, name));
        if (category === undefined) throw new Error('No category returned');
        return c.json<Category>(category, 201);
    })
    .patch('/:id', async (c) => {
        const id = pathId(c.req.param('id'));
        const { name } = await parseBody(c, updateCategorySchema);
        const category = await withFreeName(
            renameCategory(c.var.db, c.var.userId, id, name),
        );
        if (category === undefined) throw notFound();
        return c.json<Category>(category);
    })
    .delete('/:id', async (c) => {
        const { db, userId } = c.var;
        const id = pathId(c.req.param('id'));
        const category = await findCategory(db, userId, id);
        if (category === undefined) throw notFound();
        if (category.isDefault) {
            throw new ApiFailure(
                409,
                'category_is_default',
                "The three starting categories can be renamed but can't be deleted",
            );
        }
        try {
            await deleteCategory(db, userId, id);
        } catch (error) {
            if (!isForeignKeyViolation(error)) throw error;
            throw new ApiFailure(
                409,
                'category_not_empty',
                'Move or delete the places in this category first',
            );
        }
        return c.body(null, 204);
    });

export default categories;

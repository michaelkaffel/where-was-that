import * as z from 'zod';
import { pageQuerySchema, pageSchema } from './pagination';
import { planSchema } from './plans';
import { timestampSchema } from './time';
import { emailSchema, userSummarySchema } from './users';

// The admin panel (DESIGN.md, Admin panel): accounts, never what's in them.

/** An account as an admin sees it. */
export const adminUserSchema = userSummarySchema
    .omit({ avatarKey: true })
    .extend({
        email: emailSchema,
        emailVerified: z.boolean(),
        plan: planSchema,
        isAdmin: z.boolean(),
        /** How many they own, which is what the plan limits. */
        placeCount: z.number().int().min(0),
        createdAt: timestampSchema,
    });

export type AdminUser = z.infer<typeof adminUserSchema>;

/** Query string of `GET /admin/users`, such as `?q=sam&limit=20`. */
export const adminUsersQuerySchema = pageQuerySchema.extend({
    /** Part of a name, username or email. */
    q: z.string().trim().max(100).optional(),
});

export type AdminUsersQuery = z.output<typeof adminUsersQuerySchema>;

/** Response of `GET /admin/users`, the latest to join first. */
export const adminUserPageSchema = pageSchema(adminUserSchema);

export type AdminUserPage = z.infer<typeof adminUserPageSchema>;

/** Body of `PUT /admin/users/:id/plan`. */
export const setPlanSchema = z.object({ plan: planSchema });

export type SetPlan = z.infer<typeof setPlanSchema>;

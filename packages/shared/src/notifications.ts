import * as z from 'zod';
import { idSchema } from './ids';
import { pageSchema } from './pagination';
import { placeSummarySchema } from './places';
import { timestampSchema } from './time';
import { userSummarySchema } from './users';

// In-app notifications only, never email (DESIGN.md, Decisions). A
// notification about a place is deleted with the place.

/** The notifications.type column. */
export const notificationTypeSchema = z.enum([
    'friend_request',
    'friend_accepted',
    'place_shared',
]);

export type NotificationType = z.infer<typeof notificationTypeSchema>;

/** Fields every notification has. */
const notificationBaseSchema = z.object({
    id: idSchema,
    /** Who caused it: the friend who sent, accepted or shared. */
    actor: userSummarySchema,
    /** Null while unread; unread notifications make up the badge. */
    readAt: timestampSchema.nullable(),
    createdAt: timestampSchema,
});

/** One notification. Its `type` decides which other fields it has. */
export const notificationSchema = z.discriminatedUnion('type', [
    notificationBaseSchema.extend({
        type: z.literal('friend_request'),
    }),
    notificationBaseSchema.extend({
        type: z.literal('friend_accepted'),
    }),
    notificationBaseSchema.extend({
        type: z.literal('place_shared'),
        place: placeSummarySchema,
    }),
]);

export type Notification = z.infer<typeof notificationSchema>;

/** Response of `GET /notifications`: a page, plus the count for the badge. */
export const notificationPageSchema = pageSchema(notificationSchema).extend({
    unreadCount: z.int().nonnegative(),
});

export type NotificationPage = z.infer<typeof notificationPageSchema>;

/**
 * Body of `POST /notifications/read`: the ids the user has seen. Naming them,
 * rather than "all", leaves unread any that arrived after the list was shown.
 */
export const markNotificationsReadSchema = z.object({
    /** A page at most: D1 takes 100 values in one query. */
    ids: z.array(idSchema).min(1).max(50),
});

export type MarkNotificationsRead = z.infer<typeof markNotificationsReadSchema>;

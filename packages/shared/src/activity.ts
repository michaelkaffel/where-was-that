import * as z from 'zod';
import { idSchema } from './ids';
import { pageQuerySchema, pageSchema } from './pagination';
import { placeSummarySchema } from './places';
import { timestampSchema } from './time';
import { userSummarySchema } from './users';

// The dashboard's activity pane (DESIGN.md, Dashboard). A friend's events
// show only for places they have shared with you, and friend_accepted events
// show only in the two new friends' own feeds, since friend lists are
// private. Events about a place are deleted with the place.

/** The activity_events.type column. */
export const activityTypeSchema = z.enum([
    'place_added',
    'place_shared',
    'friend_accepted',
]);

export type ActivityType = z.infer<typeof activityTypeSchema>;

/** Fields every event has. */
const activityBaseSchema = z.object({
    id: idSchema,
    /** Who did it: the viewer, or one of their friends. */
    actor: userSummarySchema,
    createdAt: timestampSchema,
});

/** One event in the feed. Its `type` decides which other fields it has. */
export const activityEventSchema = z.discriminatedUnion('type', [
    activityBaseSchema.extend({
        type: z.literal('place_added'),
        place: placeSummarySchema,
    }),
    activityBaseSchema.extend({
        type: z.literal('place_shared'),
        place: placeSummarySchema,
    }),
    activityBaseSchema.extend({
        type: z.literal('friend_accepted'),
        /** The other person in the new friendship. */
        friend: userSummarySchema,
    }),
]);

export type ActivityEvent = z.infer<typeof activityEventSchema>;

/** The All, Mine and Friends tabs of the activity pane. */
export const activityFilterSchema = z.enum(['all', 'mine', 'friends']);

export type ActivityFilter = z.infer<typeof activityFilterSchema>;

/** Query string of `GET /activity`, such as `?filter=friends&limit=20`. */
export const activityQuerySchema = pageQuerySchema.extend({
    filter: activityFilterSchema.default('all'),
});

export type ActivityQueryInput = z.input<typeof activityQuerySchema>;
export type ActivityQuery = z.output<typeof activityQuerySchema>;

/** Response of `GET /activity`. */
export const activityPageSchema = pageSchema(activityEventSchema);

export type ActivityPage = z.infer<typeof activityPageSchema>;

import {
    activityTypeSchema,
    CATEGORY_COLORS,
    friendshipStatusSchema,
    notificationTypeSchema,
    planSchema,
} from '@wwt/shared';
import { sql } from 'drizzle-orm';
import {
    type AnySQLiteColumn,
    check,
    index,
    integer,
    primaryKey,
    real,
    sqliteTable,
    text,
    uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import {
    calendarDate,
    createdAt,
    enumText,
    flag,
    id,
    isOneOf,
    moment,
    NOW,
} from './columns';

// The app's tables (DESIGN.md, Database: the draft schema). Column names are
// snake_case in D1 and camelCase here: Drizzle and drizzle-kit both run with
// `casing: 'snake_case'`. Enum columns take their values from the shared zod
// enums, so the contract and the CHECK constraints can't drift apart.
//
// Foreign keys use the default NO ACTION unless they cascade: D1 enforces
// foreign keys, and NO ACTION is checked at the end of the statement, so
// deleting a user can remove their categories and the places in them in one
// cascade. A category that still has places can't be deleted on its own.

/**
 * Better Auth's user table plus the app's own columns. Better Auth needs id,
 * name (mapped to displayName), email, emailVerified, image, createdAt and
 * updatedAt; its username plugin owns username. The app's columns are
 * declared to Better Auth with `input: false` (apps/api/src/auth), so no
 * sign-up or profile request can set them.
 */
export const users = sqliteTable(
    'users',
    {
        id: id().primaryKey(),
        displayName: text().notNull(),
        /** Stored lowercase, as the shared email schema writes it. */
        email: text().notNull().unique(),
        emailVerified: flag().notNull().default(false),
        /** Better Auth's profile image URL (such as Google's); the app shows avatarKey. */
        image: text(),
        /** Stored lowercase; unique regardless of case. */
        username: text().notNull().unique(),
        /** The user's photo in R2; null shows their initials. */
        avatarKey: text(),
        isAdmin: flag().notNull().default(false),
        plan: enumText(planSchema.options).notNull().default('free'),
        isDemo: flag().notNull().default(false),
        demoExpiresAt: moment(),
        /** An account the app comes with: the welcome friend, or a demo's friend. */
        isSystem: flag().notNull().default(false),
        createdAt: createdAt(),
        updatedAt: moment().notNull().default(NOW),
    },
    (t) => [
        check('users_plan', isOneOf(t.plan, planSchema.options)),
        check('users_email_lowercase', sql`${t.email} = lower(${t.email})`),
        check(
            'users_username_lowercase',
            sql`${t.username} = lower(${t.username})`,
        ),
        check(
            'users_demo_expiry',
            sql`(${t.isDemo} = 1) = (${t.demoExpiresAt} is not null)`,
        ),
    ],
);

// Better Auth's own tables (DESIGN.md, Authentication). Their columns are the
// ones Better Auth reads and writes; it finds each table by its export name
// here and each column by its property name, and checks them on first use.

/**
 * Sign-in sessions, one row per signed-in device. The token is the session
 * cookie's value; deleting a row signs that device out.
 */
export const sessions = sqliteTable(
    'sessions',
    {
        id: id().primaryKey(),
        userId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        token: text().notNull().unique(),
        expiresAt: moment().notNull(),
        ipAddress: text(),
        userAgent: text(),
        createdAt: createdAt(),
        updatedAt: moment().notNull().default(NOW),
    },
    (t) => [index('sessions_user').on(t.userId)],
);

/**
 * Ways to sign in: a password (providerId `credential`, with the PBKDF2 hash
 * in password) or a Google link (providerId `google`, keyed by Google's
 * account id). Better Auth never returns the token or password columns.
 */
export const accounts = sqliteTable(
    'accounts',
    {
        id: id().primaryKey(),
        userId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        providerId: text().notNull(),
        accountId: text().notNull(),
        password: text(),
        accessToken: text(),
        refreshToken: text(),
        idToken: text(),
        accessTokenExpiresAt: moment(),
        refreshTokenExpiresAt: moment(),
        scope: text(),
        createdAt: createdAt(),
        updatedAt: moment().notNull().default(NOW),
    },
    (t) => [
        uniqueIndex('accounts_provider_account').on(t.providerId, t.accountId),
        index('accounts_user').on(t.userId),
    ],
);

/**
 * Short-lived tokens: email verification, password reset and the OAuth state.
 * The identifier, which holds the token, is stored as a hash
 * (`storeIdentifier: 'hashed'`), so a leaked row can't be used.
 */
export const verifications = sqliteTable(
    'verifications',
    {
        id: id().primaryKey(),
        identifier: text().notNull(),
        value: text().notNull(),
        expiresAt: moment().notNull(),
        createdAt: createdAt(),
        updatedAt: moment().notNull().default(NOW),
    },
    (t) => [index('verifications_identifier').on(t.identifier)],
);

/** Each user's categories; the three defaults are created at signup. */
export const categories = sqliteTable(
    'categories',
    {
        id: id().primaryKey(),
        ownerId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        name: text().notNull(),
        /**
         * No CHECK, unlike other enum columns: SQLite can't change one
         * without rebuilding the table, which places refer to, and this list
         * will grow. Only the API sets it. The default covers rows written
         * between a migration and its deploy.
         */
        color: enumText(CATEGORY_COLORS).notNull().default('orange'),
        isDefault: flag().notNull().default(false),
        sortOrder: integer().notNull().default(0),
        createdAt: createdAt(),
    },
    (t) => [
        uniqueIndex('categories_owner_name').on(
            t.ownerId,
            sql`lower(${t.name})`,
        ),
        check('categories_sort_order', sql`${t.sortOrder} >= 0`),
    ],
);

/**
 * Places. The id is made on the device; capturedAt is the device's capture
 * time and createdAt the server's receive time.
 */
export const places = sqliteTable(
    'places',
    {
        id: id().primaryKey(),
        ownerId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        categoryId: text()
            .notNull()
            .references(() => categories.id),
        title: text().notNull(),
        description: text().notNull().default(''),
        lat: real().notNull(),
        lng: real().notNull(),
        addressText: text(),
        visitedOn: calendarDate().notNull(),
        /** The photo in R2; it's optional. */
        imageKey: text(),
        /** Part of the demo's sample data. */
        isSample: flag().notNull().default(false),
        /** Set on a saved copy of a friend's place; null once the original is deleted. */
        copiedFromPlaceId: text().references((): AnySQLiteColumn => places.id, {
            onDelete: 'set null',
        }),
        capturedAt: moment().notNull(),
        createdAt: createdAt(),
    },
    (t) => [
        index('places_lat_lng').on(t.lat, t.lng),
        index('places_owner_category').on(t.ownerId, t.categoryId),
        index('places_category').on(t.categoryId),
        check('places_lat', sql`${t.lat} between -90 and 90`),
        check('places_lng', sql`${t.lng} between -180 and 180`),
    ],
);

/** Favorites are per user, so a friend can favorite a place shared with them. */
export const placeFavorites = sqliteTable(
    'place_favorites',
    {
        userId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        placeId: text()
            .notNull()
            .references(() => places.id, { onDelete: 'cascade' }),
    },
    (t) => [
        primaryKey({ columns: [t.userId, t.placeId] }),
        index('place_favorites_place').on(t.placeId),
    ],
);

/** Notes on a place; ids and capturedAt as for places, since notes can be added offline. */
export const notes = sqliteTable(
    'notes',
    {
        id: id().primaryKey(),
        placeId: text()
            .notNull()
            .references(() => places.id, { onDelete: 'cascade' }),
        authorId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        body: text().notNull(),
        capturedAt: moment().notNull(),
        createdAt: createdAt(),
    },
    (t) => [
        index('notes_place').on(t.placeId),
        index('notes_author').on(t.authorId),
    ],
);

/**
 * One row per pair of users, whatever the direction: userLowId < userHighId.
 * requestedBy is who asked to be friends, or who blocked. "None" is the
 * absence of a row; an unanswered request is a friend_requests row.
 */
export const friendships = sqliteTable(
    'friendships',
    {
        userLowId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        userHighId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        requestedBy: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        status: enumText(friendshipStatusSchema.options).notNull(),
        createdAt: createdAt(),
        acceptedAt: moment(),
    },
    (t) => [
        primaryKey({ columns: [t.userLowId, t.userHighId] }),
        index('friendships_high').on(t.userHighId),
        check('friendships_order', sql`${t.userLowId} < ${t.userHighId}`),
        check(
            'friendships_requested_by',
            sql`${t.requestedBy} in (${t.userLowId}, ${t.userHighId})`,
        ),
        check(
            'friendships_status',
            isOneOf(t.status, friendshipStatusSchema.options),
        ),
        check(
            'friendships_accepted_at',
            sql`(${t.status} = 'accepted') = (${t.acceptedAt} is not null)`,
        ),
    ],
);

/**
 * Unanswered friend requests (DESIGN.md, Friends and sharing). `sentTo` is
 * what the sender typed, and all they are shown. recipientId is who it
 * reaches: null when nobody matched, and once either has blocked the other,
 * with the sender none the wiser. Declining and cancelling set a time instead
 * of deleting: the sender mustn't see a decline, and cancelled requests still
 * count toward the day's limit. Rows go when accepted, or after 30 days.
 */
export const friendRequests = sqliteTable(
    'friend_requests',
    {
        id: id().primaryKey(),
        senderId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        sentTo: text().notNull(),
        recipientId: text().references(() => users.id, {
            onDelete: 'set null',
        }),
        createdAt: createdAt(),
        declinedAt: moment(),
        cancelledAt: moment(),
    },
    (t) => [
        uniqueIndex('friend_requests_live')
            .on(t.senderId, t.sentTo)
            .where(sql`${t.cancelledAt} is null`),
        index('friend_requests_sender').on(t.senderId, t.createdAt),
        index('friend_requests_recipient').on(t.recipientId),
        check(
            'friend_requests_not_to_self',
            sql`${t.recipientId} is null or ${t.recipientId} <> ${t.senderId}`,
        ),
    ],
);

/** View-only shares; rows are deleted when the friendship ends. */
export const placeShares = sqliteTable(
    'place_shares',
    {
        placeId: text()
            .notNull()
            .references(() => places.id, { onDelete: 'cascade' }),
        sharedWithUserId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        includeNotes: flag().notNull().default(false),
        sharedAt: createdAt(),
    },
    (t) => [
        primaryKey({ columns: [t.placeId, t.sharedWithUserId] }),
        index('place_shares_user').on(t.sharedWithUserId),
    ],
);

/**
 * The dashboard's activity feed. Place events carry placeId; friend_accepted
 * carries friendId.
 */
export const activityEvents = sqliteTable(
    'activity_events',
    {
        id: id().primaryKey(),
        actorId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        type: enumText(activityTypeSchema.options).notNull(),
        placeId: text().references(() => places.id, { onDelete: 'cascade' }),
        friendId: text().references(() => users.id, { onDelete: 'cascade' }),
        createdAt: createdAt(),
    },
    (t) => [
        index('activity_events_actor_created').on(t.actorId, t.createdAt),
        index('activity_events_place').on(t.placeId),
        index('activity_events_friend').on(t.friendId),
        check(
            'activity_events_type',
            isOneOf(t.type, activityTypeSchema.options),
        ),
        check(
            'activity_events_subject',
            sql`(${t.type} = 'friend_accepted') = (${t.friendId} is not null) and (${t.friendId} is null) = (${t.placeId} is not null)`,
        ),
    ],
);

/** In-app notifications; place_shared ones carry placeId. */
export const notifications = sqliteTable(
    'notifications',
    {
        id: id().primaryKey(),
        userId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        type: enumText(notificationTypeSchema.options).notNull(),
        actorId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        placeId: text().references(() => places.id, { onDelete: 'cascade' }),
        readAt: moment(),
        createdAt: createdAt(),
    },
    (t) => [
        index('notifications_user_read_created').on(
            t.userId,
            t.readAt,
            t.createdAt,
        ),
        index('notifications_actor').on(t.actorId),
        index('notifications_place').on(t.placeId),
        check(
            'notifications_type',
            isOneOf(t.type, notificationTypeSchema.options),
        ),
        check(
            'notifications_place_shared',
            sql`(${t.type} = 'place_shared') = (${t.placeId} is not null)`,
        ),
    ],
);

/** Personal invite links; only the token's hash is stored. */
export const invites = sqliteTable(
    'invites',
    {
        tokenHash: text().primaryKey(),
        inviterId: text()
            .notNull()
            .references(() => users.id, { onDelete: 'cascade' }),
        createdAt: createdAt(),
        expiresAt: moment().notNull(),
        usedBy: text().references(() => users.id, { onDelete: 'set null' }),
        usedAt: moment(),
    },
    (t) => [
        index('invites_inviter').on(t.inviterId),
        index('invites_used_by').on(t.usedBy),
        check(
            'invites_used',
            sql`${t.usedBy} is null or ${t.usedAt} is not null`,
        ),
    ],
);

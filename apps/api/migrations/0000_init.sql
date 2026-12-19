CREATE TABLE `activity_events` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`type` text NOT NULL,
	`place_id` text,
	`friend_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`friend_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "activity_events_type" CHECK("activity_events"."type" in ('place_added', 'place_shared', 'friend_accepted')),
	CONSTRAINT "activity_events_subject" CHECK(("activity_events"."type" = 'friend_accepted') = ("activity_events"."friend_id" is not null) and ("activity_events"."friend_id" is null) = ("activity_events"."place_id" is not null))
);
--> statement-breakpoint
CREATE INDEX `activity_events_actor_created` ON `activity_events` (`actor_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `activity_events_place` ON `activity_events` (`place_id`);--> statement-breakpoint
CREATE INDEX `activity_events_friend` ON `activity_events` (`friend_id`);--> statement-breakpoint
CREATE TABLE `categories` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`name` text NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "categories_sort_order" CHECK("categories"."sort_order" >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `categories_owner_name` ON `categories` (`owner_id`,lower("name"));--> statement-breakpoint
CREATE TABLE `friendships` (
	`user_low_id` text NOT NULL,
	`user_high_id` text NOT NULL,
	`requested_by` text NOT NULL,
	`status` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`accepted_at` text,
	PRIMARY KEY(`user_low_id`, `user_high_id`),
	FOREIGN KEY (`user_low_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_high_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`requested_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "friendships_order" CHECK("friendships"."user_low_id" < "friendships"."user_high_id"),
	CONSTRAINT "friendships_requested_by" CHECK("friendships"."requested_by" in ("friendships"."user_low_id", "friendships"."user_high_id")),
	CONSTRAINT "friendships_status" CHECK("friendships"."status" in ('pending', 'accepted', 'blocked')),
	CONSTRAINT "friendships_accepted_at" CHECK(("friendships"."status" = 'accepted') = ("friendships"."accepted_at" is not null))
);
--> statement-breakpoint
CREATE INDEX `friendships_high` ON `friendships` (`user_high_id`);--> statement-breakpoint
CREATE TABLE `invites` (
	`token_hash` text PRIMARY KEY NOT NULL,
	`inviter_id` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`expires_at` text NOT NULL,
	`used_by` text,
	`used_at` text,
	FOREIGN KEY (`inviter_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`used_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "invites_used" CHECK("invites"."used_by" is null or "invites"."used_at" is not null)
);
--> statement-breakpoint
CREATE INDEX `invites_inviter` ON `invites` (`inviter_id`);--> statement-breakpoint
CREATE INDEX `invites_used_by` ON `invites` (`used_by`);--> statement-breakpoint
CREATE TABLE `notes` (
	`id` text PRIMARY KEY NOT NULL,
	`place_id` text NOT NULL,
	`author_id` text NOT NULL,
	`body` text NOT NULL,
	`captured_at` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `notes_place` ON `notes` (`place_id`);--> statement-breakpoint
CREATE INDEX `notes_author` ON `notes` (`author_id`);--> statement-breakpoint
CREATE TABLE `notifications` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`type` text NOT NULL,
	`actor_id` text NOT NULL,
	`place_id` text,
	`read_at` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "notifications_type" CHECK("notifications"."type" in ('friend_request', 'friend_accepted', 'place_shared')),
	CONSTRAINT "notifications_place_shared" CHECK(("notifications"."type" = 'place_shared') = ("notifications"."place_id" is not null))
);
--> statement-breakpoint
CREATE INDEX `notifications_user_read_created` ON `notifications` (`user_id`,`read_at`,`created_at`);--> statement-breakpoint
CREATE INDEX `notifications_actor` ON `notifications` (`actor_id`);--> statement-breakpoint
CREATE INDEX `notifications_place` ON `notifications` (`place_id`);--> statement-breakpoint
CREATE TABLE `place_favorites` (
	`user_id` text NOT NULL,
	`place_id` text NOT NULL,
	PRIMARY KEY(`user_id`, `place_id`),
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `place_favorites_place` ON `place_favorites` (`place_id`);--> statement-breakpoint
CREATE TABLE `place_shares` (
	`place_id` text NOT NULL,
	`shared_with_user_id` text NOT NULL,
	`include_notes` integer DEFAULT false NOT NULL,
	`shared_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	PRIMARY KEY(`place_id`, `shared_with_user_id`),
	FOREIGN KEY (`place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`shared_with_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `place_shares_user` ON `place_shares` (`shared_with_user_id`);--> statement-breakpoint
CREATE TABLE `places` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_id` text NOT NULL,
	`category_id` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`address_text` text,
	`visited_on` text NOT NULL,
	`image_key` text,
	`is_sample` integer DEFAULT false NOT NULL,
	`copied_from_place_id` text,
	`captured_at` text NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`owner_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`copied_from_place_id`) REFERENCES `places`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "places_lat" CHECK("places"."lat" between -90 and 90),
	CONSTRAINT "places_lng" CHECK("places"."lng" between -180 and 180)
);
--> statement-breakpoint
CREATE INDEX `places_lat_lng` ON `places` (`lat`,`lng`);--> statement-breakpoint
CREATE INDEX `places_owner_category` ON `places` (`owner_id`,`category_id`);--> statement-breakpoint
CREATE INDEX `places_category` ON `places` (`category_id`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`image` text,
	`username` text NOT NULL,
	`avatar_key` text,
	`is_admin` integer DEFAULT false NOT NULL,
	`plan` text DEFAULT 'free' NOT NULL,
	`is_demo` integer DEFAULT false NOT NULL,
	`demo_expires_at` text,
	`is_system` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	CONSTRAINT "users_plan" CHECK("users"."plan" in ('free', 'paid')),
	CONSTRAINT "users_email_lowercase" CHECK("users"."email" = lower("users"."email")),
	CONSTRAINT "users_username_lowercase" CHECK("users"."username" = lower("users"."username")),
	CONSTRAINT "users_demo_expiry" CHECK(("users"."is_demo" = 1) = ("users"."demo_expires_at" is not null))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_unique` ON `users` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `users_username_unique` ON `users` (`username`);
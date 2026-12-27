CREATE TABLE `friend_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`sender_id` text NOT NULL,
	`sent_to` text NOT NULL,
	`recipient_id` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`declined_at` text,
	`cancelled_at` text,
	FOREIGN KEY (`sender_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipient_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "friend_requests_not_to_self" CHECK("friend_requests"."recipient_id" is null or "friend_requests"."recipient_id" <> "friend_requests"."sender_id")
);
--> statement-breakpoint
CREATE UNIQUE INDEX `friend_requests_live` ON `friend_requests` (`sender_id`,`sent_to`) WHERE "friend_requests"."cancelled_at" is null;--> statement-breakpoint
CREATE INDEX `friend_requests_sender` ON `friend_requests` (`sender_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `friend_requests_recipient` ON `friend_requests` (`recipient_id`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_friendships` (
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
	CONSTRAINT "friendships_order" CHECK("__new_friendships"."user_low_id" < "__new_friendships"."user_high_id"),
	CONSTRAINT "friendships_requested_by" CHECK("__new_friendships"."requested_by" in ("__new_friendships"."user_low_id", "__new_friendships"."user_high_id")),
	CONSTRAINT "friendships_status" CHECK("__new_friendships"."status" in ('accepted', 'blocked')),
	CONSTRAINT "friendships_accepted_at" CHECK(("__new_friendships"."status" = 'accepted') = ("__new_friendships"."accepted_at" is not null))
);
--> statement-breakpoint
INSERT INTO `__new_friendships`("user_low_id", "user_high_id", "requested_by", "status", "created_at", "accepted_at") SELECT "user_low_id", "user_high_id", "requested_by", "status", "created_at", "accepted_at" FROM `friendships`;--> statement-breakpoint
DROP TABLE `friendships`;--> statement-breakpoint
ALTER TABLE `__new_friendships` RENAME TO `friendships`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `friendships_high` ON `friendships` (`user_high_id`);
-- The app no longer keeps Google's tokens or photo links (DESIGN.md,
-- Authentication, Google login): clear the ones already saved.
UPDATE `accounts` SET `access_token` = NULL, `refresh_token` = NULL, `id_token` = NULL, `access_token_expires_at` = NULL, `refresh_token_expires_at` = NULL WHERE `provider_id` = 'google';--> statement-breakpoint
UPDATE `users` SET `image` = NULL WHERE `image` IS NOT NULL;

ALTER TABLE `categories` ADD `color` text DEFAULT 'orange' NOT NULL;--> statement-breakpoint
-- Written by hand: categories made before colors get theirs in display order,
-- as new ones do. The list is CATEGORY_COLORS in packages/shared.
UPDATE `categories` SET `color` = CASE (
	SELECT count(*) FROM `categories` AS `earlier`
	WHERE `earlier`.`owner_id` = `categories`.`owner_id`
	AND (`earlier`.`sort_order`, `earlier`.`id`) < (`categories`.`sort_order`, `categories`.`id`)
) % 16
	WHEN 0 THEN 'orange'
	WHEN 1 THEN 'green'
	WHEN 2 THEN 'blue'
	WHEN 3 THEN 'aqua'
	WHEN 4 THEN 'yellow'
	WHEN 5 THEN 'navy'
	WHEN 6 THEN 'lavender'
	WHEN 7 THEN 'brown'
	WHEN 8 THEN 'teal'
	WHEN 9 THEN 'maroon'
	WHEN 10 THEN 'purple'
	WHEN 11 THEN 'sand'
	WHEN 12 THEN 'amber'
	WHEN 13 THEN 'charcoal'
	WHEN 14 THEN 'pink'
	WHEN 15 THEN 'olive'
END;

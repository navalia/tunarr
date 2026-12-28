PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_media_source_library` (
	`uuid` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`media_type` text NOT NULL,
	`media_source_id` text NOT NULL,
	`last_scanned_at` integer,
	`external_key` text NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`unavailable_since` integer,
	FOREIGN KEY (`media_source_id`) REFERENCES `media_source`(`uuid`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "media_type_check" CHECK("__new_media_source_library"."media_type" in ('movies', 'shows', 'music_videos', 'other_videos', 'tracks', 'fillers'))
);
--> statement-breakpoint
INSERT INTO `__new_media_source_library`("uuid", "name", "media_type", "media_source_id", "last_scanned_at", "external_key", "enabled", "unavailable_since") SELECT "uuid", "name", "media_type", "media_source_id", "last_scanned_at", "external_key", "enabled", "unavailable_since" FROM `media_source_library`;--> statement-breakpoint
DROP TABLE `media_source_library`;--> statement-breakpoint
ALTER TABLE `__new_media_source_library` RENAME TO `media_source_library`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
ALTER TABLE `filler_show` ADD `source_library_id` text REFERENCES media_source_library(uuid) ON DELETE set null;--> statement-breakpoint
ALTER TABLE `filler_show` ADD `source_folder` text;--> statement-breakpoint
CREATE UNIQUE INDEX `filler_show_source_idx` ON `filler_show` (`source_library_id`,`source_folder`);
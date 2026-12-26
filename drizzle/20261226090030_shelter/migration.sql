CREATE TABLE `animal` (
	`id` text PRIMARY KEY,
	`slug` text NOT NULL UNIQUE,
	`name` text NOT NULL,
	`count` integer DEFAULT 1 NOT NULL,
	`species` text NOT NULL,
	`breed` text NOT NULL,
	`sex` text DEFAULT '' NOT NULL,
	`born_on` text NOT NULL,
	`weight` text DEFAULT '' NOT NULL,
	`shoulder_in` integer DEFAULT 0 NOT NULL,
	`stands_cm` integer DEFAULT 0 NOT NULL,
	`faces` text DEFAULT 'right' NOT NULL,
	`line` text DEFAULT '' NOT NULL,
	`story` text DEFAULT '' NOT NULL,
	`energy` integer DEFAULT 2 NOT NULL,
	`alone_hours` integer DEFAULT 6 NOT NULL,
	`fit` text NOT NULL,
	`fee_dollars` integer DEFAULT 0 NOT NULL,
	`resident` integer DEFAULT false NOT NULL,
	`status` text DEFAULT 'notready' NOT NULL,
	`held_for` text,
	`arrived_on` text NOT NULL,
	`adopted_at` integer,
	`went_to` text DEFAULT '' NOT NULL,
	`source` text DEFAULT 'staff' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `application` (
	`id` text PRIMARY KEY,
	`token` text NOT NULL UNIQUE,
	`animal_id` text NOT NULL,
	`open_key` text,
	`name` text,
	`email` text,
	`phone` text,
	`street` text,
	`city` text,
	`zip` text,
	`answers` text,
	`status` text DEFAULT 'new' NOT NULL,
	`reason` text,
	`answer` text,
	`answered_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`closed_at` integer,
	`scrubbed_at` integer,
	CONSTRAINT `fk_application_animal_id_animal_id_fk` FOREIGN KEY (`animal_id`) REFERENCES `animal`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `attempt` (
	`key` text NOT NULL,
	`hour` integer NOT NULL,
	`count` integer NOT NULL,
	CONSTRAINT `attempt_pk` PRIMARY KEY(`key`, `hour`)
);
--> statement-breakpoint
CREATE TABLE `change` (
	`id` text PRIMARY KEY,
	`animal_id` text,
	`what` text NOT NULL,
	`from` text DEFAULT '' NOT NULL,
	`to` text DEFAULT '' NOT NULL,
	`by` text NOT NULL,
	`at` integer NOT NULL,
	CONSTRAINT `fk_change_animal_id_animal_id_fk` FOREIGN KEY (`animal_id`) REFERENCES `animal`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `day` (
	`id` text PRIMARY KEY,
	`animal_id` text NOT NULL,
	`start` integer NOT NULL,
	`end` integer NOT NULL,
	`kind` text NOT NULL,
	`label` text NOT NULL,
	CONSTRAINT `fk_day_animal_id_animal_id_fk` FOREIGN KEY (`animal_id`) REFERENCES `animal`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `email_day` (
	`day` text PRIMARY KEY,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `foster` (
	`id` text PRIMARY KEY,
	`token` text NOT NULL UNIQUE,
	`open_key` text UNIQUE,
	`name` text,
	`email` text,
	`phone` text,
	`street` text,
	`city` text,
	`zip` text,
	`answers` text,
	`status` text DEFAULT 'new' NOT NULL,
	`reason` text,
	`answer` text,
	`answered_by` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`closed_at` integer,
	`scrubbed_at` integer
);
--> statement-breakpoint
CREATE TABLE `invitation` (
	`id` text PRIMARY KEY,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`token_hash` text NOT NULL UNIQUE,
	`invited_by` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `meta` (
	`key` text PRIMARY KEY,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `need` (
	`id` text PRIMARY KEY,
	`label` text NOT NULL,
	`amount` text DEFAULT '' NOT NULL,
	`position` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `note` (
	`id` text PRIMARY KEY,
	`animal_id` text,
	`application_id` text,
	`kind` text NOT NULL,
	`body` text NOT NULL,
	`by` text NOT NULL,
	`at` integer NOT NULL,
	CONSTRAINT `fk_note_animal_id_animal_id_fk` FOREIGN KEY (`animal_id`) REFERENCES `animal`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `photo` (
	`id` text PRIMARY KEY,
	`animal_id` text NOT NULL,
	`kind` text NOT NULL,
	`src` text NOT NULL,
	`stored` integer DEFAULT false NOT NULL,
	`alt` text DEFAULT '' NOT NULL,
	`width` integer DEFAULT 0 NOT NULL,
	`height` integer DEFAULT 0 NOT NULL,
	`share` integer DEFAULT 0 NOT NULL,
	`position` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `fk_photo_animal_id_animal_id_fk` FOREIGN KEY (`animal_id`) REFERENCES `animal`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `shift` (
	`id` text PRIMARY KEY,
	`date` text NOT NULL,
	`name` text NOT NULL,
	`what` text NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`places` integer NOT NULL,
	`needs` integer NOT NULL,
	`cancelled` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `signup` (
	`id` text PRIMARY KEY,
	`shift_id` text NOT NULL,
	`volunteer_id` text NOT NULL,
	`place` integer NOT NULL,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_signup_shift_id_shift_id_fk` FOREIGN KEY (`shift_id`) REFERENCES `shift`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_signup_volunteer_id_volunteer_id_fk` FOREIGN KEY (`volunteer_id`) REFERENCES `volunteer`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `staff_member` (
	`user_id` text PRIMARY KEY,
	`role` text NOT NULL,
	`created_at` integer NOT NULL,
	`removed_at` integer,
	CONSTRAINT `fk_staff_member_user_id_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `visit` (
	`id` text PRIMARY KEY,
	`application_id` text NOT NULL UNIQUE,
	`slot` text NOT NULL UNIQUE,
	`created_at` integer NOT NULL,
	CONSTRAINT `fk_visit_application_id_application_id_fk` FOREIGN KEY (`application_id`) REFERENCES `application`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `volunteer` (
	`id` text PRIMARY KEY,
	`token` text NOT NULL UNIQUE,
	`email` text NOT NULL UNIQUE,
	`name` text NOT NULL,
	`phone` text NOT NULL,
	`about` text DEFAULT '' NOT NULL,
	`emails` integer DEFAULT true NOT NULL,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `animal_status_idx` ON `animal` (`status`);--> statement-breakpoint
CREATE UNIQUE INDEX `application_open_idx` ON `application` (`animal_id`,`open_key`);--> statement-breakpoint
CREATE INDEX `application_status_idx` ON `application` (`status`,`closed_at`);--> statement-breakpoint
CREATE INDEX `attempt_hour_idx` ON `attempt` (`hour`);--> statement-breakpoint
CREATE INDEX `change_animal_idx` ON `change` (`animal_id`,`at`);--> statement-breakpoint
CREATE INDEX `day_animal_idx` ON `day` (`animal_id`,`start`);--> statement-breakpoint
CREATE INDEX `foster_status_idx` ON `foster` (`status`);--> statement-breakpoint
CREATE INDEX `note_animal_idx` ON `note` (`animal_id`);--> statement-breakpoint
CREATE INDEX `note_application_idx` ON `note` (`application_id`);--> statement-breakpoint
CREATE INDEX `photo_animal_idx` ON `photo` (`animal_id`,`position`);--> statement-breakpoint
CREATE INDEX `shift_date_idx` ON `shift` (`date`);--> statement-breakpoint
CREATE UNIQUE INDEX `signup_place_idx` ON `signup` (`shift_id`,`place`);--> statement-breakpoint
CREATE UNIQUE INDEX `signup_person_idx` ON `signup` (`shift_id`,`volunteer_id`);
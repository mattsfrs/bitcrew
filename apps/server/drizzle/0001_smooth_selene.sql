CREATE TABLE `meeting_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`meeting_id` text NOT NULL,
	`agent_id` text NOT NULL,
	`round` integer NOT NULL,
	`seq` integer NOT NULL,
	`status` text NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`error` text,
	`pid` integer,
	`session_id` text,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	FOREIGN KEY (`meeting_id`) REFERENCES `meetings`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`agent_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `meeting_messages_meeting_idx` ON `meeting_messages` (`meeting_id`);--> statement-breakpoint
CREATE TABLE `meetings` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`agenda` text NOT NULL,
	`project_id` text,
	`participant_ids` text NOT NULL,
	`rounds` integer DEFAULT 1 NOT NULL,
	`model` text DEFAULT 'haiku' NOT NULL,
	`status` text NOT NULL,
	`approval_id` text,
	`shift_id` text,
	`minutes_path` text,
	`error` text,
	`created_at` integer NOT NULL,
	`started_at` integer,
	`ended_at` integer,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`approval_id`) REFERENCES `approvals`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`shift_id`) REFERENCES `work_shifts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `meetings_status_idx` ON `meetings` (`status`);
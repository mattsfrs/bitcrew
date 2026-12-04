CREATE TABLE `jira_config` (
	`id` text PRIMARY KEY NOT NULL,
	`enabled` integer DEFAULT false NOT NULL,
	`base_url` text NOT NULL,
	`email` text NOT NULL,
	`token_secret` text,
	`token_last4` text,
	`jql` text NOT NULL,
	`interval_ms` integer NOT NULL,
	`project_id` text NOT NULL,
	`routes` text NOT NULL,
	`comments_enabled` integer DEFAULT false NOT NULL,
	`transitions_enabled` integer DEFAULT false NOT NULL,
	`transition_on_start` text DEFAULT '' NOT NULL,
	`transition_on_done` text DEFAULT '' NOT NULL,
	`last_poll_at` integer,
	`last_ok_at` integer,
	`next_poll_at` integer,
	`failures` integer DEFAULT 0 NOT NULL,
	`last_error` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `jira_links` (
	`issue_key` text PRIMARY KEY NOT NULL,
	`issue_id` text NOT NULL,
	`issue_url` text NOT NULL,
	`task_id` text NOT NULL,
	`summary` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`task_id`) REFERENCES `tasks`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jira_links_task_idx` ON `jira_links` (`task_id`);--> statement-breakpoint
CREATE TABLE `jira_outbox` (
	`id` text PRIMARY KEY NOT NULL,
	`issue_key` text NOT NULL,
	`kind` text NOT NULL,
	`body` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`next_attempt_at` integer NOT NULL,
	`last_error` text,
	`created_at` integer NOT NULL,
	`sent_at` integer
);
--> statement-breakpoint
CREATE INDEX `jira_outbox_status_idx` ON `jira_outbox` (`status`);--> statement-breakpoint
PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`key` text NOT NULL,
	`project_id` text NOT NULL,
	`parent_id` text,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`objective` text DEFAULT '' NOT NULL,
	`assignee_id` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`priority` text DEFAULT 'medium' NOT NULL,
	`complexity` text DEFAULT 'M' NOT NULL,
	`expected_result` text DEFAULT '' NOT NULL,
	`acceptance_criteria` text NOT NULL,
	`risks` text NOT NULL,
	`scope` text NOT NULL,
	`scope_hash` text NOT NULL,
	`restrictions` text DEFAULT '' NOT NULL,
	`created_by` text NOT NULL,
	`correction_cycle` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`assignee_id`) REFERENCES `agents`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_tasks`("id", "key", "project_id", "parent_id", "title", "description", "objective", "assignee_id", "status", "priority", "complexity", "expected_result", "acceptance_criteria", "risks", "scope", "scope_hash", "restrictions", "created_by", "correction_cycle", "created_at", "updated_at") SELECT "id", "key", "project_id", "parent_id", "title", "description", "objective", "assignee_id", "status", "priority", "complexity", "expected_result", "acceptance_criteria", "risks", "scope", "scope_hash", "restrictions", "created_by", "correction_cycle", "created_at", "updated_at" FROM `tasks`;--> statement-breakpoint
DROP TABLE `tasks`;--> statement-breakpoint
ALTER TABLE `__new_tasks` RENAME TO `tasks`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `tasks_project_idx` ON `tasks` (`project_id`);--> statement-breakpoint
CREATE INDEX `tasks_status_idx` ON `tasks` (`status`);--> statement-breakpoint
CREATE INDEX `tasks_assignee_idx` ON `tasks` (`assignee_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `tasks_key_idx` ON `tasks` (`key`);
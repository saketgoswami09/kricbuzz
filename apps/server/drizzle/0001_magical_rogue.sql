CREATE TABLE "matches" (
	"id" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"current_innings" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
INSERT INTO "matches" ("id", "status", "current_innings")
VALUES ('demo', 'live', 1)
ON CONFLICT ("id") DO NOTHING;

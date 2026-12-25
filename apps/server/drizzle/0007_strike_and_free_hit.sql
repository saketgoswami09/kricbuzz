ALTER TABLE "balls" ADD COLUMN "non_striker" text;--> statement-breakpoint
ALTER TABLE "balls" ADD COLUMN "free_hit" boolean DEFAULT false NOT NULL;
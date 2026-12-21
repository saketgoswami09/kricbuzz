CREATE TYPE "public"."extras_type" AS ENUM('none', 'wide', 'no_ball', 'bye', 'leg_bye');--> statement-breakpoint
CREATE TYPE "public"."wicket_type" AS ENUM('caught', 'bowled', 'lbw', 'run_out', 'stumped', 'hit_wicket');--> statement-breakpoint
CREATE TABLE "balls" (
	"id" serial PRIMARY KEY NOT NULL,
	"match_id" text NOT NULL,
	"seq" integer NOT NULL,
	"innings" integer NOT NULL,
	"over" integer NOT NULL,
	"ball_in_over" integer NOT NULL,
	"batter" text NOT NULL,
	"bowler" text NOT NULL,
	"runs_bat" integer NOT NULL,
	"extras_type" "extras_type" NOT NULL,
	"extras_runs" integer NOT NULL,
	"is_legal" boolean NOT NULL,
	"is_wicket" boolean NOT NULL,
	"wicket_type" "wicket_type",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "balls_match_id_seq_unique" ON "balls" USING btree ("match_id","seq");
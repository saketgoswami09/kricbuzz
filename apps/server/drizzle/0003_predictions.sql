CREATE TYPE "public"."prediction_bucket" AS ENUM('0-5', '6-10', '11+');--> statement-breakpoint
CREATE TABLE "predictions" (
	"match_id" text NOT NULL,
	"innings" integer NOT NULL,
	"over" integer NOT NULL,
	"user_id" uuid NOT NULL,
	"bucket" "prediction_bucket" NOT NULL,
	CONSTRAINT "predictions_match_id_innings_over_user_id_pk" PRIMARY KEY("match_id","innings","over","user_id"),
	CONSTRAINT "predictions_innings_positive" CHECK ("predictions"."innings" > 0),
	CONSTRAINT "predictions_over_nonnegative" CHECK ("predictions"."over" >= 0)
);
--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
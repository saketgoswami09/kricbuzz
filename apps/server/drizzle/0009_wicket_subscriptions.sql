CREATE TABLE "wicket_subscriptions" (
	"match_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"auth" text NOT NULL,
	"p256dh" text NOT NULL,
	CONSTRAINT "wicket_subscriptions_match_id_endpoint_pk" PRIMARY KEY("match_id","endpoint")
);
--> statement-breakpoint
ALTER TABLE "wicket_subscriptions" ADD CONSTRAINT "wicket_subscriptions_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;
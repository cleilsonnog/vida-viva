ALTER TABLE "families" ADD COLUMN "anonymized_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "anonymized_by" uuid;--> statement-breakpoint
ALTER TABLE "families" ADD CONSTRAINT "families_anonymized_by_users_id_fk" FOREIGN KEY ("anonymized_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
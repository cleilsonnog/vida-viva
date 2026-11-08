ALTER TYPE "public"."area" ADD VALUE 'SOCIAL';--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "social_updated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "social_updated_by" uuid;--> statement-breakpoint
ALTER TABLE "families" ADD CONSTRAINT "families_social_updated_by_users_id_fk" FOREIGN KEY ("social_updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
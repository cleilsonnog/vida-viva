ALTER TABLE "people" ADD COLUMN "rg" text;--> statement-breakpoint
CREATE INDEX "people_rg_idx" ON "people" USING btree ("rg");
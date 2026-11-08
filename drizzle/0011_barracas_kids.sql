ALTER TYPE "public"."movement_type" ADD VALUE 'SAIDA_BARRACA';--> statement-breakpoint
ALTER TYPE "public"."movement_type" ADD VALUE 'DEVOLUCAO_BARRACA';--> statement-breakpoint
CREATE TABLE "booth_tallies" (
	"booth_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booth_tallies_booth_id_event_id_pk" PRIMARY KEY("booth_id","event_id"),
	CONSTRAINT "booth_tallies_count_not_negative" CHECK ("booth_tallies"."count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "booths" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area" "area" NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stock_movements" ADD COLUMN "booth_id" uuid;--> statement-breakpoint
ALTER TABLE "booth_tallies" ADD CONSTRAINT "booth_tallies_booth_id_booths_id_fk" FOREIGN KEY ("booth_id") REFERENCES "public"."booths"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booth_tallies" ADD CONSTRAINT "booth_tallies_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booths" ADD CONSTRAINT "booths_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "booths_area_name_idx" ON "booths" USING btree ("area","name");--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_booth_id_booths_id_fk" FOREIGN KEY ("booth_id") REFERENCES "public"."booths"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "stock_movements_booth_event_idx" ON "stock_movements" USING btree ("booth_id","event_id");
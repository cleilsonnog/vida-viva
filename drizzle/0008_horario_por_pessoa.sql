ALTER TABLE "volunteer_slots" DROP CONSTRAINT "volunteer_slots_event_area_name_start_key";--> statement-breakpoint
ALTER TABLE "volunteer_slots" DROP CONSTRAINT "volunteer_slots_time_range";--> statement-breakpoint
DROP INDEX "volunteer_assignments_slot_user_idx";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "start_time" time;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "end_time" time;--> statement-breakpoint
ALTER TABLE "volunteer_assignments" ADD COLUMN "start_time" time;--> statement-breakpoint
ALTER TABLE "volunteer_assignments" ADD COLUMN "end_time" time;--> statement-breakpoint
-- Dados: o horário do posto passa para cada pessoa escalada nele.--> statement-breakpoint
UPDATE "volunteer_assignments" a SET "start_time" = s."start_time", "end_time" = s."end_time" FROM "volunteer_slots" s WHERE s."id" = a."slot_id";--> statement-breakpoint
-- Postos repetidos (mesmo nome em horários diferentes) viram um só: fica o mais antigo, com o maior "precisa de".--> statement-breakpoint
CREATE TEMP TABLE "slot_merge" AS SELECT "id", first_value("id") OVER w AS "keep_id", max("needed") OVER (PARTITION BY "event_id", "area", "name") AS "needed" FROM "volunteer_slots" WINDOW w AS (PARTITION BY "event_id", "area", "name" ORDER BY "created_at", "id");--> statement-breakpoint
UPDATE "volunteer_assignments" a SET "slot_id" = m."keep_id" FROM "slot_merge" m WHERE m."id" = a."slot_id" AND m."id" <> m."keep_id";--> statement-breakpoint
UPDATE "volunteer_slots" s SET "needed" = m."needed" FROM "slot_merge" m WHERE m."id" = s."id" AND m."id" = m."keep_id";--> statement-breakpoint
DELETE FROM "volunteer_slots" s USING "slot_merge" m WHERE m."id" = s."id" AND m."id" <> m."keep_id";--> statement-breakpoint
DROP TABLE "slot_merge";--> statement-breakpoint
CREATE INDEX "volunteer_assignments_slot_idx" ON "volunteer_assignments" USING btree ("slot_id");--> statement-breakpoint
CREATE UNIQUE INDEX "volunteer_slots_event_area_name_idx" ON "volunteer_slots" USING btree ("event_id","area","name");--> statement-breakpoint
ALTER TABLE "volunteer_slots" DROP COLUMN "start_time";--> statement-breakpoint
ALTER TABLE "volunteer_slots" DROP COLUMN "end_time";--> statement-breakpoint
ALTER TABLE "volunteer_assignments" ADD CONSTRAINT "volunteer_assignments_time_range" CHECK (("volunteer_assignments"."start_time" is null and "volunteer_assignments"."end_time" is null) or ("volunteer_assignments"."start_time" is not null and "volunteer_assignments"."end_time" > "volunteer_assignments"."start_time"));
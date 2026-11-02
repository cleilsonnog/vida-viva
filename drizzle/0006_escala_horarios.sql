DROP INDEX "volunteer_slots_event_area_name_idx";--> statement-breakpoint
ALTER TABLE "volunteer_slots" ADD COLUMN "start_time" time;--> statement-breakpoint
ALTER TABLE "volunteer_slots" ADD COLUMN "end_time" time;--> statement-breakpoint
ALTER TABLE "volunteer_slots" ADD CONSTRAINT "volunteer_slots_event_area_name_start_key" UNIQUE NULLS NOT DISTINCT("event_id","area","name","start_time");--> statement-breakpoint
ALTER TABLE "volunteer_slots" ADD CONSTRAINT "volunteer_slots_time_range" CHECK (("volunteer_slots"."start_time" is null and "volunteer_slots"."end_time" is null) or ("volunteer_slots"."start_time" is not null and "volunteer_slots"."end_time" > "volunteer_slots"."start_time"));
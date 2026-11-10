CREATE TABLE "attendances" (
	"family_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"people_count" integer,
	"via" text NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "attendances_family_id_event_id_pk" PRIMARY KEY("family_id","event_id"),
	CONSTRAINT "attendances_people_count_range" CHECK ("attendances"."people_count" between 1 and 99)
);
--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "attendances" ADD CONSTRAINT "attendances_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "attendances_event_idx" ON "attendances" USING btree ("event_id");--> statement-breakpoint
-- Presença dos eventos que já aconteceram: quem foi cadastrado, recebeu entrega ou atendimento no evento.
-- Família de uma pessoa só já entra com 1 pessoa.
INSERT INTO "attendances" ("family_id", "event_id", "people_count", "via", "user_id", "created_at", "updated_at")
SELECT f."id", f."first_event_id",
       CASE WHEN (SELECT count(*) FROM "people" p WHERE p."family_id" = f."id") = 1 THEN 1 END,
       'CADASTRO', f."created_by", f."created_at", f."created_at"
FROM "families" f
WHERE f."first_event_id" IS NOT NULL AND f."created_by" IS NOT NULL
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "attendances" ("family_id", "event_id", "people_count", "via", "user_id", "created_at", "updated_at")
SELECT DISTINCT ON (d."family_id", d."event_id") d."family_id", d."event_id",
       CASE WHEN (SELECT count(*) FROM "people" p WHERE p."family_id" = d."family_id") = 1 THEN 1 END,
       'ENTREGA', d."user_id", d."created_at", d."created_at"
FROM "distributions" d
WHERE d."event_id" IS NOT NULL
ORDER BY d."family_id", d."event_id", d."created_at"
ON CONFLICT DO NOTHING;--> statement-breakpoint
INSERT INTO "attendances" ("family_id", "event_id", "people_count", "via", "user_id", "created_at", "updated_at")
SELECT DISTINCT ON (s."family_id", s."event_id") s."family_id", s."event_id",
       CASE WHEN (SELECT count(*) FROM "people" p WHERE p."family_id" = s."family_id") = 1 THEN 1 END,
       'ATENDIMENTO', s."user_id", s."created_at", s."created_at"
FROM "services" s
WHERE s."event_id" IS NOT NULL
ORDER BY s."family_id", s."event_id", s."created_at"
ON CONFLICT DO NOTHING;

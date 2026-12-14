-- Membro da igreja (dez/2026): vazio = visitante. Fichas existentes continuam visitantes.
ALTER TABLE "families" ADD COLUMN "church_member_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "families" ADD COLUMN "church_member_by" uuid;--> statement-breakpoint
ALTER TABLE "families" ADD CONSTRAINT "families_church_member_by_users_id_fk" FOREIGN KEY ("church_member_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;
CREATE TYPE "public"."age_group" AS ENUM('BEBE', 'INFANTIL', 'JUVENIL', 'ADULTO', 'TODAS');--> statement-breakpoint
CREATE TYPE "public"."area" AS ENUM('CADASTRO', 'ROUPAS', 'KIDS', 'CESTAS');--> statement-breakpoint
CREATE TYPE "public"."area_role" AS ENUM('COORDENADOR', 'VOLUNTARIO');--> statement-breakpoint
CREATE TYPE "public"."enrollment_status" AS ENUM('EM_AVALIACAO', 'ATIVA', 'PAUSADA', 'ENCERRADA');--> statement-breakpoint
CREATE TYPE "public"."follow_up_type" AS ENUM('VISITA', 'LIGACAO', 'ATENDIMENTO', 'OUTRO');--> statement-breakpoint
CREATE TYPE "public"."gender" AS ENUM('FEMININO', 'MASCULINO');--> statement-breakpoint
CREATE TYPE "public"."housing" AS ENUM('PROPRIA', 'ALUGADA', 'CEDIDA', 'OCUPACAO', 'SITUACAO_DE_RUA', 'OUTRO');--> statement-breakpoint
CREATE TYPE "public"."income_range" AS ENUM('SEM_RENDA', 'ATE_MEIO_SM', 'MEIO_A_1_SM', '1_A_2_SM', 'ACIMA_2_SM', 'NAO_INFORMADO');--> statement-breakpoint
CREATE TYPE "public"."item_gender" AS ENUM('FEMININO', 'MASCULINO', 'UNISSEX');--> statement-breakpoint
CREATE TYPE "public"."movement_type" AS ENUM('ENTRADA_DOACAO', 'ENTRADA_COMPRA', 'SAIDA_ENTREGA', 'AJUSTE_CONTAGEM', 'DESCARTE');--> statement-breakpoint
CREATE TYPE "public"."registration_status" AS ENUM('RAPIDO', 'COMPLETO');--> statement-breakpoint
CREATE TYPE "public"."relationship" AS ENUM('RESPONSAVEL', 'CONJUGE', 'FILHO', 'ENTEADO', 'NETO', 'PAI_MAE', 'IRMAO', 'OUTRO');--> statement-breakpoint
CREATE TYPE "public"."size_type" AS ENUM('ROUPA', 'ROUPA_INFANTIL', 'CALCADO', 'NENHUM');--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entity_id" text,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "basket_enrollments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"status" "enrollment_status" DEFAULT 'EM_AVALIACAO' NOT NULL,
	"start_date" date,
	"end_date" date,
	"reason" text,
	"approved_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area" "area" NOT NULL,
	"name" text NOT NULL,
	"size_type" "size_type" DEFAULT 'NENHUM' NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "distribution_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"distribution_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	CONSTRAINT "distribution_lines_quantity_positive" CHECK ("distribution_lines"."quantity" > 0)
);
--> statement-breakpoint
CREATE TABLE "distribution_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"area" "area" NOT NULL,
	"category_id" uuid,
	"max_per_person" integer NOT NULL,
	CONSTRAINT "distribution_rules_unique" UNIQUE NULLS NOT DISTINCT("event_id","area","category_id"),
	CONSTRAINT "distribution_rules_max_positive" CHECK ("distribution_rules"."max_per_person" > 0)
);
--> statement-breakpoint
CREATE TABLE "distributions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area" "area" NOT NULL,
	"event_id" uuid,
	"family_id" uuid NOT NULL,
	"person_id" uuid,
	"reference_month" date,
	"user_id" uuid NOT NULL,
	"override_by" uuid,
	"override_reason" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "donation_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"area" "area" NOT NULL,
	"received_at" date NOT NULL,
	"donor" text,
	"notes" text,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"date" date NOT NULL,
	"notes" text,
	"active" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "families" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" serial NOT NULL,
	"status" "registration_status" DEFAULT 'RAPIDO' NOT NULL,
	"phone" text,
	"street" text,
	"number" text,
	"neighborhood" text,
	"city" text,
	"reference" text,
	"income_range" "income_range" DEFAULT 'NAO_INFORMADO' NOT NULL,
	"housing" "housing",
	"government_benefits" text,
	"social_notes" text,
	"consent_at" timestamp with time zone,
	"consent_version" text,
	"consent_collected_by" uuid,
	"first_event_id" uuid,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "families_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "follow_ups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"type" "follow_up_type" NOT NULL,
	"date" date NOT NULL,
	"notes" text NOT NULL,
	"next_step" text,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"category_id" uuid NOT NULL,
	"gender" "item_gender" DEFAULT 'UNISSEX' NOT NULL,
	"age_group" "age_group" DEFAULT 'TODAS' NOT NULL,
	"size" text DEFAULT '' NOT NULL,
	"active" boolean DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE "people" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"family_id" uuid NOT NULL,
	"full_name" text NOT NULL,
	"search_name" text NOT NULL,
	"cpf" text,
	"birth_date" date,
	"gender" "gender",
	"relationship" "relationship" DEFAULT 'OUTRO' NOT NULL,
	"is_responsible" boolean DEFAULT false NOT NULL,
	"shirt_size" text,
	"pants_size" text,
	"shoe_size" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "people_cpf_unique" UNIQUE("cpf")
);
--> statement-breakpoint
CREATE TABLE "stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_id" uuid NOT NULL,
	"quantity" integer NOT NULL,
	"type" "movement_type" NOT NULL,
	"event_id" uuid,
	"batch_id" uuid,
	"distribution_id" uuid,
	"notes" text,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stock_movements_quantity_not_zero" CHECK ("stock_movements"."quantity" <> 0)
);
--> statement-breakpoint
CREATE TABLE "user_areas" (
	"user_id" uuid NOT NULL,
	"area" "area" NOT NULL,
	"role" "area_role" DEFAULT 'VOLUNTARIO' NOT NULL,
	CONSTRAINT "user_areas_user_id_area_pk" PRIMARY KEY("user_id","area")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"is_admin" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "basket_enrollments" ADD CONSTRAINT "basket_enrollments_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "basket_enrollments" ADD CONSTRAINT "basket_enrollments_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution_lines" ADD CONSTRAINT "distribution_lines_distribution_id_distributions_id_fk" FOREIGN KEY ("distribution_id") REFERENCES "public"."distributions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution_lines" ADD CONSTRAINT "distribution_lines_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution_rules" ADD CONSTRAINT "distribution_rules_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distribution_rules" ADD CONSTRAINT "distribution_rules_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributions" ADD CONSTRAINT "distributions_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributions" ADD CONSTRAINT "distributions_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributions" ADD CONSTRAINT "distributions_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."people"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributions" ADD CONSTRAINT "distributions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "distributions" ADD CONSTRAINT "distributions_override_by_users_id_fk" FOREIGN KEY ("override_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "donation_batches" ADD CONSTRAINT "donation_batches_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "families" ADD CONSTRAINT "families_consent_collected_by_users_id_fk" FOREIGN KEY ("consent_collected_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "families" ADD CONSTRAINT "families_first_event_id_events_id_fk" FOREIGN KEY ("first_event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "families" ADD CONSTRAINT "families_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "people" ADD CONSTRAINT "people_family_id_families_id_fk" FOREIGN KEY ("family_id") REFERENCES "public"."families"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_batch_id_donation_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."donation_batches"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_distribution_id_distributions_id_fk" FOREIGN KEY ("distribution_id") REFERENCES "public"."distributions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stock_movements" ADD CONSTRAINT "stock_movements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_areas" ADD CONSTRAINT "user_areas_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_logs_entity_idx" ON "audit_logs" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "basket_enrollments_open_idx" ON "basket_enrollments" USING btree ("family_id") WHERE "basket_enrollments"."status" <> 'ENCERRADA';--> statement-breakpoint
CREATE UNIQUE INDEX "categories_area_name_idx" ON "categories" USING btree ("area","name");--> statement-breakpoint
CREATE INDEX "distributions_person_event_idx" ON "distributions" USING btree ("person_id","event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "distributions_basket_month_idx" ON "distributions" USING btree ("family_id","reference_month") WHERE "distributions"."area" = 'CESTAS';--> statement-breakpoint
CREATE INDEX "families_phone_idx" ON "families" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "follow_ups_family_idx" ON "follow_ups" USING btree ("family_id");--> statement-breakpoint
CREATE UNIQUE INDEX "items_variant_idx" ON "items" USING btree ("category_id","gender","age_group","size");--> statement-breakpoint
CREATE INDEX "people_family_idx" ON "people" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "people_search_name_idx" ON "people" USING btree ("search_name");--> statement-breakpoint
CREATE UNIQUE INDEX "people_one_responsible_idx" ON "people" USING btree ("family_id") WHERE "people"."is_responsible";--> statement-breakpoint
CREATE INDEX "stock_movements_item_idx" ON "stock_movements" USING btree ("item_id");
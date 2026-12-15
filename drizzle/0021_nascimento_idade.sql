-- Nascimento sem a data (dez/2026): só a idade (data estimada) ou "não sabe". Vazio = data exata.
CREATE TYPE "public"."birth_date_kind" AS ENUM('IDADE', 'NAO_SABE');--> statement-breakpoint
ALTER TABLE "people" ADD COLUMN "birth_date_kind" "birth_date_kind";
ALTER TYPE "public"."movement_type" ADD VALUE 'SAIDA_DOACAO';--> statement-breakpoint
ALTER TABLE "stock_movements" ADD COLUMN "recipient" text;
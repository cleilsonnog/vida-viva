ALTER TYPE "public"."age_group" ADD VALUE 'INFANTO_JUVENIL' BEFORE 'JUVENIL';--> statement-breakpoint
-- Ficha de estoque (nov/2026): Bermuda e Short separados; Macacão e Macaquinho entram no catálogo.
UPDATE "categories" SET "name" = 'Bermuda'
  WHERE "area" = 'ROUPAS' AND "name" = 'Bermuda / Short'
  AND NOT EXISTS (SELECT 1 FROM "categories" WHERE "area" = 'ROUPAS' AND "name" = 'Bermuda');--> statement-breakpoint
INSERT INTO "categories" ("area", "name", "size_type") VALUES
  ('ROUPAS', 'Short', 'ROUPA'),
  ('ROUPAS', 'Macacão', 'ROUPA'),
  ('ROUPAS', 'Macaquinho', 'ROUPA')
  ON CONFLICT DO NOTHING;

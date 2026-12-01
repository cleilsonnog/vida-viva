-- Bebê (nov/2026, pedido da equipe): a faixa "12-18M" passou a ser "13-18M" (o 12 já está em 9-12M).
-- Se já existir a variante 13-18M (digitada à mão), a antiga fica como está para não violar o índice único.
UPDATE "items" i SET "size" = '13-18M'
  WHERE i."size" = '12-18M'
  AND NOT EXISTS (
    SELECT 1 FROM "items" o
    WHERE o."category_id" = i."category_id" AND o."gender" = i."gender"
      AND o."age_group" = i."age_group" AND o."size" = '13-18M'
  );--> statement-breakpoint
UPDATE "people" SET "shirt_size" = '13-18M' WHERE "shirt_size" = '12-18M';--> statement-breakpoint
UPDATE "people" SET "pants_size" = '13-18M' WHERE "pants_size" = '12-18M';

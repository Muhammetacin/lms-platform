-- Besluit Muhammet 28-12-2026: het klasboek hoort bij elke school. Standaard aan, ook voor de scholen die er al zijn.
ALTER TABLE "Organization" ALTER COLUMN "classbookEnabled" SET DEFAULT true;
UPDATE "Organization" SET "classbookEnabled" = true WHERE NOT "classbookEnabled";

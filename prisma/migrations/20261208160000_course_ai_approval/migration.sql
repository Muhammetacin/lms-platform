-- Cursussen met AI-inhoud hebben goedkeuring van een schoolbeheerder nodig voor publicatie.
ALTER TABLE "Course" ADD COLUMN "aiContent" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Course" ADD COLUMN "aiApprovedAt" TIMESTAMP(3);
ALTER TABLE "Course" ADD COLUMN "aiApprovedById" UUID;

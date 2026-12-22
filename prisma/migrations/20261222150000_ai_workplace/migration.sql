-- v1.6.0 AI-werkplek: the platform administrator picks the AI model per school.
ALTER TABLE "OrganizationAiSettings" ADD COLUMN "model" TEXT;

-- "Eerder gemaakt" lists a school's proposals, newest first, per teacher.
CREATE INDEX "AiGeneration_organizationId_status_createdAt_idx" ON "AiGeneration"("organizationId", "status", "createdAt");

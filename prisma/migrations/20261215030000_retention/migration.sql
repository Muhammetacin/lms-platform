-- LMS-160 (#170): bewaartermijnen. Deactivation date per membership; inactive memberships without a
-- date get their last update as a best estimate, so the 12-month term also applies to them.
ALTER TYPE "AuditAction" ADD VALUE 'EMPLOYEE_RETENTION_DELETED';

ALTER TABLE "OrganizationMembership" ADD COLUMN "deactivatedAt" TIMESTAMP(3);

UPDATE "OrganizationMembership" SET "deactivatedAt" = "updatedAt" WHERE "active" = false;

CREATE INDEX "OrganizationMembership_deactivatedAt_idx" ON "OrganizationMembership"("deactivatedAt");

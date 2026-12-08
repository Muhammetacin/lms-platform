-- LMS-140 deel 2: klasbadges met geldigheid; de leraar keurt jaarlijks opnieuw goed of verlengt niet.

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'CLASS_BADGE_RENEWED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASS_BADGE_RENEWAL_DECLINED';

-- AlterTable
ALTER TABLE "ClassBadgeAward" ADD COLUMN     "renewalDeclinedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "ClassBadgeAward_organizationId_expiresAt_idx" ON "ClassBadgeAward"("organizationId", "expiresAt");


ALTER TABLE "ClassBadgeAward" ADD CONSTRAINT "ClassBadgeAward_renewal_check" CHECK (
    "renewalDeclinedAt" IS NULL OR "expiresAt" IS NOT NULL
);

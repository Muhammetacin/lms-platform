-- LMS-140: klasbadges die een leraar toekent (bv. een surah uit het hoofd), optioneel met een geldigheid.
-- CreateEnum
CREATE TYPE "ClassBadgeGrade" AS ENUM ('BRONZE', 'SILVER', 'GOLD');

-- CreateEnum
CREATE TYPE "ClassBadgeIcon" AS ENUM ('BOOK', 'STAR', 'MOON', 'HEART', 'MEDAL', 'LAMP', 'PEN', 'HANDS');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'CLASS_BADGE_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASS_BADGE_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASS_BADGE_DELETED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASS_BADGE_AWARDED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASS_BADGE_REVOKED';

-- CreateTable
CREATE TABLE "ClassBadge" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "titleNl" TEXT NOT NULL,
    "titleTr" TEXT,
    "descriptionNl" TEXT,
    "descriptionTr" TEXT,
    "icon" "ClassBadgeIcon" NOT NULL,
    "grade" "ClassBadgeGrade" NOT NULL,
    "validityMonths" INTEGER,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassBadge_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassBadgeAward" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "badgeId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "awardedById" UUID NOT NULL,
    "note" TEXT,
    "awardedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "revokedById" UUID,

    CONSTRAINT "ClassBadgeAward_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClassBadge_organizationId_titleNl_key" ON "ClassBadge"("organizationId", "titleNl");

-- CreateIndex
CREATE UNIQUE INDEX "ClassBadge_id_organizationId_key" ON "ClassBadge"("id", "organizationId");

-- CreateIndex
CREATE INDEX "ClassBadgeAward_organizationId_membershipId_idx" ON "ClassBadgeAward"("organizationId", "membershipId");

-- CreateIndex
CREATE INDEX "ClassBadgeAward_organizationId_badgeId_idx" ON "ClassBadgeAward"("organizationId", "badgeId");

-- AddForeignKey
ALTER TABLE "ClassBadge" ADD CONSTRAINT "ClassBadge_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassBadgeAward" ADD CONSTRAINT "ClassBadgeAward_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassBadgeAward" ADD CONSTRAINT "ClassBadgeAward_badgeId_organizationId_fkey" FOREIGN KEY ("badgeId", "organizationId") REFERENCES "ClassBadge"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassBadgeAward" ADD CONSTRAINT "ClassBadgeAward_membershipId_organizationId_fkey" FOREIGN KEY ("membershipId", "organizationId") REFERENCES "OrganizationMembership"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;


-- Een leerling heeft een klasbadge hoogstens één keer tegelijk (ingetrokken toekenningen blijven als historiek).
CREATE UNIQUE INDEX "ClassBadgeAward_active_key" ON "ClassBadgeAward"("badgeId", "membershipId") WHERE "revokedAt" IS NULL;

ALTER TABLE "ClassBadge" ADD CONSTRAINT "ClassBadge_bounds_check" CHECK (
    char_length(btrim("titleNl")) BETWEEN 1 AND 60
    AND ("titleTr" IS NULL OR char_length(btrim("titleTr")) BETWEEN 1 AND 60)
    AND ("descriptionNl" IS NULL OR char_length("descriptionNl") <= 300)
    AND ("descriptionTr" IS NULL OR char_length("descriptionTr") <= 300)
    AND ("validityMonths" IS NULL OR "validityMonths" BETWEEN 1 AND 60)
);

ALTER TABLE "ClassBadgeAward" ADD CONSTRAINT "ClassBadgeAward_bounds_check" CHECK (
    ("note" IS NULL OR char_length("note") <= 200)
    AND ("expiresAt" IS NULL OR "expiresAt" > "approvedAt")
    AND ("revokedAt" IS NULL) = ("revokedById" IS NULL)
);

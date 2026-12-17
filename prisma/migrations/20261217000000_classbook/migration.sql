-- LMS-162 (#194): Klasboek: lesmomenten per klas met lesnotitie/huiswerk en aanwezigheid per leerling; module per school (standaard uit).
-- CreateEnum
CREATE TYPE "ClassAttendanceStatus" AS ENUM ('PRESENT', 'LATE', 'EXCUSED', 'ABSENT');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuditAction" ADD VALUE 'CLASSBOOK_ENABLED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASSBOOK_DISABLED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASS_SESSION_CREATED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASS_SESSION_UPDATED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASS_SESSION_DELETED';
ALTER TYPE "AuditAction" ADD VALUE 'CLASS_ATTENDANCE_RECORDED';

-- AlterTable
ALTER TABLE "Organization" ADD COLUMN     "classbookEnabled" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "ClassSession" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "teamId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "startTime" TEXT,
    "topic" TEXT NOT NULL,
    "summary" TEXT,
    "homework" TEXT,
    "createdById" UUID NOT NULL,
    "updatedById" UUID,
    "attendanceTakenAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClassAttendance" (
    "sessionId" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "membershipId" UUID NOT NULL,
    "status" "ClassAttendanceStatus" NOT NULL,
    "note" TEXT,
    "recordedById" UUID NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClassAttendance_pkey" PRIMARY KEY ("sessionId","membershipId")
);

-- CreateIndex
CREATE INDEX "ClassSession_organizationId_teamId_date_idx" ON "ClassSession"("organizationId", "teamId", "date");

-- CreateIndex
CREATE INDEX "ClassSession_organizationId_date_idx" ON "ClassSession"("organizationId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "ClassSession_id_organizationId_key" ON "ClassSession"("id", "organizationId");

-- CreateIndex
CREATE INDEX "ClassAttendance_organizationId_membershipId_idx" ON "ClassAttendance"("organizationId", "membershipId");

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_teamId_organizationId_fkey" FOREIGN KEY ("teamId", "organizationId") REFERENCES "Team"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassAttendance" ADD CONSTRAINT "ClassAttendance_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassAttendance" ADD CONSTRAINT "ClassAttendance_sessionId_organizationId_fkey" FOREIGN KEY ("sessionId", "organizationId") REFERENCES "ClassSession"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClassAttendance" ADD CONSTRAINT "ClassAttendance_membershipId_organizationId_fkey" FOREIGN KEY ("membershipId", "organizationId") REFERENCES "OrganizationMembership"("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE;


-- Databasecontroles
ALTER TABLE "ClassSession"
  ADD CONSTRAINT "ClassSession_topic_length" CHECK (char_length("topic") BETWEEN 1 AND 120),
  ADD CONSTRAINT "ClassSession_summary_length" CHECK ("summary" IS NULL OR char_length("summary") <= 2000),
  ADD CONSTRAINT "ClassSession_homework_length" CHECK ("homework" IS NULL OR char_length("homework") <= 1000),
  ADD CONSTRAINT "ClassSession_start_time_format" CHECK ("startTime" IS NULL OR "startTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');

ALTER TABLE "ClassAttendance"
  ADD CONSTRAINT "ClassAttendance_note_length" CHECK ("note" IS NULL OR char_length("note") <= 200);

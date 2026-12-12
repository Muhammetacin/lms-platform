-- LMS-142 (#145): meldingen en tickets (indienen door leraar en hoger, triage door de platformbeheerder).

-- CreateEnum
CREATE TYPE "FeedbackCategory" AS ENUM ('BUG', 'FEATURE', 'CHANGE', 'UX', 'QUESTION', 'LESSON_CONTENT');

-- CreateEnum
CREATE TYPE "FeedbackStatus" AS ENUM ('NEW', 'IN_REVIEW', 'PLANNED', 'IN_PROGRESS', 'DELIVERED', 'REJECTED', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "FeedbackPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "FeedbackEpicStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'DONE');

-- CreateEnum
CREATE TYPE "FeedbackCommentKind" AS ENUM ('COMMENT', 'INTERNAL_NOTE', 'STATUS_CHANGE', 'PRIORITY_CHANGE', 'CATEGORY_CHANGE', 'EPIC_CHANGE', 'DUPLICATE');

-- CreateTable
CREATE TABLE "FeedbackTicket" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "organizationId" UUID NOT NULL,
    "authorUserId" UUID,
    "authorRole" "OrganizationRole",
    "category" "FeedbackCategory" NOT NULL,
    "status" "FeedbackStatus" NOT NULL DEFAULT 'NEW',
    "priority" "FeedbackPriority",
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "stepsToReproduce" TEXT,
    "expected" TEXT,
    "actual" TEXT,
    "courseId" UUID,
    "lessonId" UUID,
    "courseTitleSnapshot" TEXT,
    "lessonTitleSnapshot" TEXT,
    "pagePath" TEXT,
    "userAgent" TEXT,
    "viewport" TEXT,
    "appVersion" TEXT,
    "language" TEXT,
    "theme" TEXT,
    "epicId" UUID,
    "duplicateOfId" UUID,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedbackTicket_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackEpic" (
    "id" UUID NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "FeedbackEpicStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeedbackEpic_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackAttachment" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "bytes" BYTEA NOT NULL,
    "uploadedByUserId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackAttachment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeedbackComment" (
    "id" UUID NOT NULL,
    "ticketId" UUID NOT NULL,
    "authorUserId" UUID,
    "kind" "FeedbackCommentKind" NOT NULL,
    "body" TEXT,
    "fromValue" TEXT,
    "toValue" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeedbackComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FeedbackTicket_number_key" ON "FeedbackTicket"("number");

-- CreateIndex
CREATE INDEX "FeedbackTicket_status_createdAt_idx" ON "FeedbackTicket"("status", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackTicket_organizationId_createdAt_idx" ON "FeedbackTicket"("organizationId", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackTicket_authorUserId_createdAt_idx" ON "FeedbackTicket"("authorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackTicket_epicId_idx" ON "FeedbackTicket"("epicId");

-- CreateIndex
CREATE INDEX "FeedbackTicket_category_createdAt_idx" ON "FeedbackTicket"("category", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackTicket_duplicateOfId_idx" ON "FeedbackTicket"("duplicateOfId");

-- CreateIndex
CREATE INDEX "FeedbackTicket_closedAt_idx" ON "FeedbackTicket"("closedAt");

-- CreateIndex
CREATE INDEX "FeedbackEpic_status_createdAt_idx" ON "FeedbackEpic"("status", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackAttachment_ticketId_createdAt_idx" ON "FeedbackAttachment"("ticketId", "createdAt");

-- CreateIndex
CREATE INDEX "FeedbackComment_ticketId_createdAt_idx" ON "FeedbackComment"("ticketId", "createdAt");

-- AddForeignKey
ALTER TABLE "FeedbackTicket" ADD CONSTRAINT "FeedbackTicket_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackTicket" ADD CONSTRAINT "FeedbackTicket_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackTicket" ADD CONSTRAINT "FeedbackTicket_courseId_fkey" FOREIGN KEY ("courseId") REFERENCES "Course"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackTicket" ADD CONSTRAINT "FeedbackTicket_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackTicket" ADD CONSTRAINT "FeedbackTicket_epicId_fkey" FOREIGN KEY ("epicId") REFERENCES "FeedbackEpic"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackTicket" ADD CONSTRAINT "FeedbackTicket_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "FeedbackTicket"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackAttachment" ADD CONSTRAINT "FeedbackAttachment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "FeedbackTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackAttachment" ADD CONSTRAINT "FeedbackAttachment_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackComment" ADD CONSTRAINT "FeedbackComment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "FeedbackTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FeedbackComment" ADD CONSTRAINT "FeedbackComment_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Database guards (the API checks the same, this keeps data consistent whatever writes it).
ALTER TABLE "FeedbackTicket"
  ADD CONSTRAINT "FeedbackTicket_title_length" CHECK (char_length("title") BETWEEN 1 AND 120),
  ADD CONSTRAINT "FeedbackTicket_description_length" CHECK (char_length("description") BETWEEN 1 AND 5000),
  ADD CONSTRAINT "FeedbackTicket_not_duplicate_of_self" CHECK ("duplicateOfId" IS NULL OR "duplicateOfId" <> "id"),
  -- A link to an original only on a duplicate. The original may be deleted later (link becomes NULL, status stays).
  ADD CONSTRAINT "FeedbackTicket_duplicate_link_needs_status" CHECK ("duplicateOfId" IS NULL OR "status" = 'DUPLICATE'),
  ADD CONSTRAINT "FeedbackTicket_closed_at_matches_status" CHECK (("status" IN ('DELIVERED', 'REJECTED', 'DUPLICATE')) = ("closedAt" IS NOT NULL));

ALTER TABLE "FeedbackAttachment"
  ADD CONSTRAINT "FeedbackAttachment_media_type" CHECK ("mediaType" IN ('image/png', 'image/jpeg', 'image/webp')),
  ADD CONSTRAINT "FeedbackAttachment_size" CHECK ("size" BETWEEN 1 AND 5242880 AND "size" = octet_length("bytes"));

ALTER TABLE "FeedbackComment"
  ADD CONSTRAINT "FeedbackComment_body_length" CHECK ("body" IS NULL OR char_length("body") <= 3000);

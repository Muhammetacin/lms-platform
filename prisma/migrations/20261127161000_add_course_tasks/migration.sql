ALTER TABLE "Lesson" DROP CONSTRAINT "Lesson_type_content_consistency_check";
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_type_content_consistency_check" CHECK (
  ("type" IN ('TEXT', 'TASK') AND "contentUrl" IS NULL)
  OR ("type" IN ('VIDEO', 'PDF', 'IMAGE', 'LINK') AND "textContent" IS NULL)
  OR ("type" = 'QUIZ' AND "textContent" IS NULL AND "contentUrl" IS NULL)
);
CREATE TYPE "TaskSubmissionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "TaskSubmission" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "lessonId" UUID NOT NULL,
  "membershipId" UUID NOT NULL,
  "requestId" UUID NOT NULL,
  "text" TEXT NOT NULL,
  "status" "TaskSubmissionStatus" NOT NULL DEFAULT 'PENDING',
  "feedback" TEXT,
  "reviewedAt" TIMESTAMP(3),
  "reviewerId" UUID,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "TaskSubmission_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "TaskSubmission_lessonId_organizationId_fkey" FOREIGN KEY ("lessonId", "organizationId")
    REFERENCES "Lesson" ("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TaskSubmission_membershipId_organizationId_fkey" FOREIGN KEY ("membershipId", "organizationId")
    REFERENCES "OrganizationMembership" ("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "TaskSubmission_review_state" CHECK (
    ("status" = 'PENDING' AND "reviewedAt" IS NULL AND "reviewerId" IS NULL AND "feedback" IS NULL)
    OR ("status" = 'APPROVED' AND "reviewedAt" IS NOT NULL AND "reviewerId" IS NOT NULL)
    OR ("status" = 'REJECTED' AND "reviewedAt" IS NOT NULL AND "reviewerId" IS NOT NULL AND "feedback" IS NOT NULL)
  )
);

CREATE UNIQUE INDEX "TaskSubmission_lessonId_membershipId_requestId_key"
  ON "TaskSubmission" ("lessonId", "membershipId", "requestId");
CREATE UNIQUE INDEX "TaskSubmission_one_open_or_approved"
  ON "TaskSubmission" ("lessonId", "membershipId") WHERE "status" IN ('PENDING', 'APPROVED');
CREATE INDEX "TaskSubmission_organizationId_lessonId_status_idx"
  ON "TaskSubmission" ("organizationId", "lessonId", "status");

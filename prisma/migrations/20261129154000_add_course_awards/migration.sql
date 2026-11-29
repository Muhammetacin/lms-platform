CREATE TYPE "CourseAwardKind" AS ENUM ('BADGE', 'CERTIFICATE');
ALTER TABLE "Course" ADD COLUMN "awardKind" "CourseAwardKind";

CREATE TABLE "CourseAward" (
  "id" UUID NOT NULL,
  "organizationId" UUID NOT NULL,
  "courseId" UUID NOT NULL,
  "membershipId" UUID NOT NULL,
  "kind" "CourseAwardKind" NOT NULL,
  "courseTitle" TEXT NOT NULL,
  "organizationName" TEXT NOT NULL,
  "recipientName" TEXT NOT NULL,
  "issuedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CourseAward_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CourseAward_courseId_organizationId_fkey" FOREIGN KEY ("courseId", "organizationId")
    REFERENCES "Course" ("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CourseAward_membershipId_organizationId_fkey" FOREIGN KEY ("membershipId", "organizationId")
    REFERENCES "OrganizationMembership" ("id", "organizationId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "CourseAward_courseId_membershipId_key" ON "CourseAward" ("courseId", "membershipId");
CREATE INDEX "CourseAward_organizationId_membershipId_issuedAt_idx" ON "CourseAward" ("organizationId", "membershipId", "issuedAt");

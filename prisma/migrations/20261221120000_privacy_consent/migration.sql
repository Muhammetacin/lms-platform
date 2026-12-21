-- LMS-208: users confirm the privacy statement before they use Kademe.
ALTER TABLE "User" ADD COLUMN "privacyAcceptedVersion" TEXT;
ALTER TABLE "User" ADD COLUMN "privacyAcceptedAt" TIMESTAMP(3);

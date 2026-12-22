-- LMS-186 (#265): the learner decides whether classmates see their trophies, badges and certificates. Off by default.
ALTER TABLE "OrganizationMembership" ADD COLUMN "rewardsShared" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "TaskSubmission_membershipId_organizationId_idx" ON "TaskSubmission"("membershipId", "organizationId");

CREATE TABLE "LearnerProfilePhoto" (
    "membershipId" UUID NOT NULL,
    "mediaType" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    CONSTRAINT "LearnerProfilePhoto_pkey" PRIMARY KEY ("membershipId"),
    CONSTRAINT "LearnerProfilePhoto_membershipId_fkey" FOREIGN KEY ("membershipId")
        REFERENCES "OrganizationMembership"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

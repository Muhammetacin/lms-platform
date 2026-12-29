-- v2.0.38: "Onthoud dit toestel 7 dagen" bij de tweestapslogin, en het terugzetten door de platformbeheerder.
CREATE TABLE "TrustedDevice" (
    "tokenHash" TEXT NOT NULL,
    "userId" UUID NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TrustedDevice_pkey" PRIMARY KEY ("tokenHash")
);

CREATE INDEX "TrustedDevice_userId_idx" ON "TrustedDevice"("userId");

ALTER TABLE "TrustedDevice" ADD CONSTRAINT "TrustedDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TYPE "AuditAction" ADD VALUE 'TWO_FACTOR_RESET';
ALTER TYPE "AuditAction" ADD VALUE 'TWO_FACTOR_REQUIRED_ENABLED';
ALTER TYPE "AuditAction" ADD VALUE 'TWO_FACTOR_REQUIRED_DISABLED';

-- Verplicht voor directeur en schoolbeheerder, per school. NULL = nog niet gekozen: aan op productie, uit elders.
ALTER TABLE "Organization" ADD COLUMN "twoFactorRequired" BOOLEAN;

CREATE TYPE "AiGenerationKind" AS ENUM ('QUIZ');

CREATE TYPE "AiGenerationStatus" AS ENUM ('PENDING', 'DRAFT', 'APPLIED', 'DISCARDED', 'FAILED');

CREATE TABLE "OrganizationAiSettings" (
    "organizationId" UUID NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "monthlyBudgetCents" INTEGER NOT NULL DEFAULT 0,
    "dailyLimitPerMember" INTEGER NOT NULL DEFAULT 20,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OrganizationAiSettings_pkey" PRIMARY KEY ("organizationId"),
    CONSTRAINT "OrganizationAiSettings_budget_check" CHECK ("monthlyBudgetCents" >= 0),
    CONSTRAINT "OrganizationAiSettings_daily_limit_check" CHECK ("dailyLimitPerMember" >= 1)
);

CREATE TABLE "AiGeneration" (
    "id" UUID NOT NULL,
    "organizationId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "kind" "AiGenerationKind" NOT NULL,
    "status" "AiGenerationStatus" NOT NULL DEFAULT 'PENDING',
    "model" TEXT NOT NULL,
    "sourceLessonIds" UUID[],
    "request" JSONB NOT NULL,
    "output" JSONB,
    "error" TEXT,
    "inputTokens" INTEGER NOT NULL DEFAULT 0,
    "outputTokens" INTEGER NOT NULL DEFAULT 0,
    "costMicroUsd" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AiGeneration_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AiGeneration_id_organizationId_key" ON "AiGeneration"("id", "organizationId");
CREATE INDEX "AiGeneration_organizationId_createdAt_idx" ON "AiGeneration"("organizationId", "createdAt");
CREATE INDEX "AiGeneration_organizationId_userId_createdAt_idx" ON "AiGeneration"("organizationId", "userId", "createdAt");

ALTER TABLE "OrganizationAiSettings" ADD CONSTRAINT "OrganizationAiSettings_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AiGeneration" ADD CONSTRAINT "AiGeneration_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

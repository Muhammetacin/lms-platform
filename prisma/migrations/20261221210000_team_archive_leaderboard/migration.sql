-- Kademe 2.0 (v1.4.20, #215): scorebord per klas aan/uit en klassen archiveren (lessen, aanwezigheid en XP blijven bewaard).
ALTER TABLE "Team" ADD COLUMN "leaderboardEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Team" ADD COLUMN "archivedAt" TIMESTAMP(3);
ALTER TYPE "AuditAction" ADD VALUE 'TEAM_ARCHIVED';
ALTER TYPE "AuditAction" ADD VALUE 'TEAM_RESTORED';

-- Kademe 2.0 (v1.4.10): speelsheid per klas (de leerling mag zelf wisselen) en scorebord per school aan/uit.
CREATE TYPE "Playfulness" AS ENUM ('CALM', 'FESTIVE');
ALTER TABLE "Organization" ADD COLUMN "leaderboardEnabled" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Team" ADD COLUMN "playfulness" "Playfulness" NOT NULL DEFAULT 'CALM';
ALTER TABLE "OrganizationMembership" ADD COLUMN "playfulnessChoice" "Playfulness";
ALTER TYPE "AuditAction" ADD VALUE 'LEADERBOARD_ENABLED';
ALTER TYPE "AuditAction" ADD VALUE 'LEADERBOARD_DISABLED';

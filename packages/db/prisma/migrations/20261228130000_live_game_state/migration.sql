-- Bisher wurde kein Live-Spiel gespeichert, die Tabelle ist leer
DELETE FROM "live_games";

-- AlterTable
ALTER TABLE "live_games" DROP COLUMN "match",
DROP COLUMN "start_team_index",
DROP COLUMN "started_at",
DROP COLUMN "actions",
DROP COLUMN "paused_by",
DROP COLUMN "is_paused",
ADD COLUMN     "ended_by" TEXT,
ADD COLUMN     "game" JSONB NOT NULL,
ADD COLUMN     "saving_device_id" UUID,
ADD COLUMN     "state" JSONB NOT NULL;

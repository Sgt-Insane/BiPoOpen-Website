-- Bisher wurde keine Lobby gespeichert, die Tabellen sind leer
DELETE FROM "lobbies";

-- AlterTable
ALTER TABLE "lobbies" DROP COLUMN "cup_colors",
DROP COLUMN "host_id",
DROP COLUMN "status",
ADD COLUMN     "location" JSONB;

-- AlterTable
ALTER TABLE "lobby_players" DROP CONSTRAINT "lobby_players_pkey",
DROP COLUMN "has_phone",
ADD COLUMN     "id" UUID NOT NULL,
ALTER COLUMN "device_id" DROP NOT NULL,
ADD CONSTRAINT "lobby_players_pkey" PRIMARY KEY ("id");

-- CreateIndex
CREATE INDEX "lobby_players_device_id_idx" ON "lobby_players"("device_id");

-- CreateIndex
CREATE UNIQUE INDEX "lobby_players_lobby_id_device_id_key" ON "lobby_players"("lobby_id", "device_id");

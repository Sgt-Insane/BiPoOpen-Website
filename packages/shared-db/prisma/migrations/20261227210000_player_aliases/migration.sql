-- CreateTable
CREATE TABLE "player_aliases" (
    "key" TEXT NOT NULL,
    "player_id" UUID NOT NULL,

    CONSTRAINT "player_aliases_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE INDEX "player_aliases_player_id_idx" ON "player_aliases"("player_id");

-- AddForeignKey
ALTER TABLE "player_aliases" ADD CONSTRAINT "player_aliases_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Der Knecht meldet Shots, bevor das Spiel gespeichert ist
ALTER TABLE "shots" DROP CONSTRAINT "shots_game_id_fkey";

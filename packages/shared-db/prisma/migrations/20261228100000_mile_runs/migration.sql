-- CreateTable
CREATE TABLE "mile_runs" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "game_id" UUID,
    "completed_at" DATE NOT NULL,

    CONSTRAINT "mile_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mile_runs_player_id_game_id_key" ON "mile_runs"("player_id", "game_id");

-- AddForeignKey
ALTER TABLE "mile_runs" ADD CONSTRAINT "mile_runs_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mile_runs" ADD CONSTRAINT "mile_runs_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE SET NULL ON UPDATE CASCADE;

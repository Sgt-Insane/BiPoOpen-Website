-- CreateTable
CREATE TABLE "game_videos" (
    "game_id" UUID NOT NULL,
    "seconds" DOUBLE PRECISION NOT NULL,
    "bytes" INTEGER NOT NULL,
    "hidden_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "game_videos_pkey" PRIMARY KEY ("game_id")
);

-- CreateTable
CREATE TABLE "video_pieces" (
    "id" UUID NOT NULL,
    "game_id" UUID NOT NULL,
    "camera_id" UUID NOT NULL,
    "left_side" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "ended_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "video_pieces_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "jobs" (
    "id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "run_at" TIMESTAMPTZ(3) NOT NULL,
    "claim_id" UUID,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "failed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "video_pieces_game_id_idx" ON "video_pieces"("game_id");

-- CreateIndex
CREATE UNIQUE INDEX "jobs_key_key" ON "jobs"("key");

-- CreateIndex
CREATE INDEX "jobs_run_at_idx" ON "jobs"("run_at");

-- AddForeignKey
ALTER TABLE "game_videos" ADD CONSTRAINT "game_videos_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Neue Kategorie "Highlights": Wer bisher nur gefolgte Spieler oder gar keine Spiele wollte, bekommt dieselbe Auswahl
UPDATE "push_subscriptions"
SET "preferences" = "preferences" || CASE
    WHEN 'followed' IN ("preferences"->>'openGames', "preferences"->>'leagueGames', "preferences"->>'tournamentResults')
      THEN '{"highlights": "followed"}'::jsonb
    WHEN "preferences"->>'openGames' = 'off'
      AND "preferences"->>'leagueGames' = 'off'
      AND "preferences"->>'tournamentResults' = 'off'
      THEN '{"highlights": "off"}'::jsonb
    ELSE '{"highlights": "all"}'::jsonb
  END;

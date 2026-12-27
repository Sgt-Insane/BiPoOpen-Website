-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "competition_type" AS ENUM ('tournament', 'league', 'cup');

-- CreateEnum
CREATE TYPE "stage_type" AS ENUM ('group', 'ko', 'season', 'final_four', 'cup_round');

-- CreateEnum
CREATE TYPE "game_event_type" AS ENUM ('hit', 'miss', 'airball', 'bomb', 'bouncer', 'trickshot', 'onfire', 'ballsback', 'lastCup', 'deathcup', 'owncup', 'penalty', 'turnStart', 'reRack', 'nachwurf', 'overtime');

-- CreateTable
CREATE TABLE "players" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "image_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "short_name" TEXT,
    "logo_id" UUID,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_members" (
    "team_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "player_id" UUID NOT NULL,

    CONSTRAINT "team_members_pkey" PRIMARY KEY ("team_id","position")
);

-- CreateTable
CREATE TABLE "competitions" (
    "id" UUID NOT NULL,
    "type" "competition_type" NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "season" TEXT,
    "division" SMALLINT,
    "date" DATE,
    "is_ranked" BOOLEAN NOT NULL DEFAULT true,
    "settings" JSONB NOT NULL,

    CONSTRAINT "competitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "competition_teams" (
    "competition_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "withdrawn" BOOLEAN NOT NULL DEFAULT false,
    "logo_id" UUID,

    CONSTRAINT "competition_teams_pkey" PRIMARY KEY ("competition_id","team_id")
);

-- CreateTable
CREATE TABLE "stages" (
    "id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "type" "stage_type" NOT NULL,
    "name" TEXT NOT NULL,
    "position" SMALLINT NOT NULL,
    "best_of" SMALLINT NOT NULL DEFAULT 1,

    CONSTRAINT "stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "stage_teams" (
    "stage_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,

    CONSTRAINT "stage_teams_pkey" PRIMARY KEY ("stage_id","team_id")
);

-- CreateTable
CREATE TABLE "matchups" (
    "id" UUID NOT NULL,
    "stage_id" UUID NOT NULL,
    "position" SMALLINT NOT NULL,
    "team1_id" UUID,
    "team2_id" UUID,
    "is_bye" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "matchups_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "games" (
    "id" UUID NOT NULL,
    "stage_id" UUID,
    "matchup_id" UUID,
    "played_at" TIMESTAMPTZ(3),
    "ended_at" TIMESTAMPTZ(3),
    "location_id" UUID,
    "referee_id" UUID,
    "referee_name" TEXT,
    "cup_colors" TEXT[],
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "games_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "game_sides" (
    "game_id" UUID NOT NULL,
    "side" SMALLINT NOT NULL,
    "team_id" UUID,
    "score" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "game_sides_pkey" PRIMARY KEY ("game_id","side")
);

-- CreateTable
CREATE TABLE "game_players" (
    "game_id" UUID NOT NULL,
    "side" SMALLINT NOT NULL,
    "position" SMALLINT NOT NULL,
    "player_id" UUID,
    "score" DOUBLE PRECISION,

    CONSTRAINT "game_players_pkey" PRIMARY KEY ("game_id","side","position")
);

-- CreateTable
CREATE TABLE "game_events" (
    "game_id" UUID NOT NULL,
    "seq" SMALLINT NOT NULL,
    "type" "game_event_type" NOT NULL,
    "side" SMALLINT NOT NULL,
    "position" SMALLINT,
    "data" JSONB NOT NULL,
    "time" TIMESTAMPTZ(3),

    CONSTRAINT "game_events_pkey" PRIMARY KEY ("game_id","seq")
);

-- CreateTable
CREATE TABLE "game_recordings" (
    "game_id" UUID NOT NULL,
    "engine_version" INTEGER NOT NULL,
    "actions" JSONB NOT NULL,

    CONSTRAINT "game_recordings_pkey" PRIMARY KEY ("game_id")
);

-- CreateTable
CREATE TABLE "locations" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "approx" BOOLEAN NOT NULL DEFAULT false,
    "is_fixed" BOOLEAN NOT NULL DEFAULT false,
    "radius" INTEGER,

    CONSTRAINT "locations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shots" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "game_id" UUID,
    "team_name" TEXT,
    "opponent_name" TEXT,
    "reason" TEXT NOT NULL DEFAULT 'airball',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "drunk_at" TIMESTAMPTZ(3),

    CONSTRAINT "shots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "media" (
    "id" UUID NOT NULL,
    "mime" TEXT NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_games" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "match" JSONB NOT NULL,
    "start_team_index" SMALLINT,
    "started_at" TIMESTAMPTZ(3),
    "actions" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'live',
    "paused_by" TEXT,
    "is_paused" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "live_games_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_devices" (
    "id" UUID NOT NULL,
    "live_game_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "name" TEXT,
    "side" SMALLINT,
    "position" SMALLINT,
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_devices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lobbies" (
    "id" UUID NOT NULL,
    "code" TEXT NOT NULL,
    "host_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'lobby',
    "game_kind" TEXT NOT NULL DEFAULT 'open',
    "cup_colors" TEXT[],
    "live_game_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lobbies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lobby_players" (
    "lobby_id" UUID NOT NULL,
    "device_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "side" SMALLINT NOT NULL,
    "has_phone" BOOLEAN NOT NULL DEFAULT true,
    "is_ready" BOOLEAN NOT NULL DEFAULT false,
    "joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "lobby_players_pkey" PRIMARY KEY ("lobby_id","device_id")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "preferences" JSONB NOT NULL,
    "user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_follows" (
    "subscription_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,

    CONSTRAINT "push_follows_pkey" PRIMARY KEY ("subscription_id","player_id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "key" TEXT NOT NULL,
    "sent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recipients" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "player_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_credentials" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "type" TEXT NOT NULL,
    "secret_hash" TEXT NOT NULL,

    CONSTRAINT "user_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "user_id" UUID NOT NULL,
    "role" TEXT NOT NULL,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id","role")
);

-- CreateTable
CREATE TABLE "sessions" (
    "token_hash" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("token_hash")
);

-- CreateIndex
CREATE UNIQUE INDEX "players_slug_key" ON "players"("slug");

-- CreateIndex
CREATE INDEX "team_members_player_id_idx" ON "team_members"("player_id");

-- CreateIndex
CREATE UNIQUE INDEX "team_members_team_id_player_id_key" ON "team_members"("team_id", "player_id");

-- CreateIndex
CREATE UNIQUE INDEX "competitions_slug_key" ON "competitions"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "competitions_type_season_division_key" ON "competitions"("type", "season", "division");

-- CreateIndex
CREATE INDEX "competition_teams_team_id_idx" ON "competition_teams"("team_id");

-- CreateIndex
CREATE UNIQUE INDEX "stages_competition_id_position_key" ON "stages"("competition_id", "position");

-- CreateIndex
CREATE INDEX "stage_teams_team_id_idx" ON "stage_teams"("team_id");

-- CreateIndex
CREATE INDEX "matchups_team1_id_idx" ON "matchups"("team1_id");

-- CreateIndex
CREATE INDEX "matchups_team2_id_idx" ON "matchups"("team2_id");

-- CreateIndex
CREATE UNIQUE INDEX "matchups_stage_id_position_key" ON "matchups"("stage_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "matchups_id_stage_id_key" ON "matchups"("id", "stage_id");

-- CreateIndex
CREATE INDEX "games_played_at_idx" ON "games"("played_at" DESC);

-- CreateIndex
CREATE INDEX "games_stage_id_idx" ON "games"("stage_id");

-- CreateIndex
CREATE INDEX "games_matchup_id_idx" ON "games"("matchup_id");

-- CreateIndex
CREATE INDEX "games_location_id_idx" ON "games"("location_id");

-- CreateIndex
CREATE INDEX "game_sides_team_id_idx" ON "game_sides"("team_id");

-- CreateIndex
CREATE INDEX "game_players_player_id_idx" ON "game_players"("player_id");

-- CreateIndex
CREATE INDEX "shots_player_id_idx" ON "shots"("player_id");

-- CreateIndex
CREATE INDEX "shots_game_id_idx" ON "shots"("game_id");

-- CreateIndex
CREATE UNIQUE INDEX "live_games_code_key" ON "live_games"("code");

-- CreateIndex
CREATE INDEX "live_games_updated_at_idx" ON "live_games"("updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "live_devices_token_hash_key" ON "live_devices"("token_hash");

-- CreateIndex
CREATE INDEX "live_devices_live_game_id_idx" ON "live_devices"("live_game_id");

-- CreateIndex
CREATE UNIQUE INDEX "lobbies_code_key" ON "lobbies"("code");

-- CreateIndex
CREATE INDEX "lobbies_updated_at_idx" ON "lobbies"("updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscriptions_user_id_idx" ON "push_subscriptions"("user_id");

-- CreateIndex
CREATE INDEX "push_follows_player_id_idx" ON "push_follows"("player_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_name_key" ON "users"("name");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "users_player_id_key" ON "users"("player_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_credentials_user_id_type_key" ON "user_credentials"("user_id", "type");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- AddForeignKey
ALTER TABLE "players" ADD CONSTRAINT "players_image_id_fkey" FOREIGN KEY ("image_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_logo_id_fkey" FOREIGN KEY ("logo_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_teams" ADD CONSTRAINT "competition_teams_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_teams" ADD CONSTRAINT "competition_teams_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "competition_teams" ADD CONSTRAINT "competition_teams_logo_id_fkey" FOREIGN KEY ("logo_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stages" ADD CONSTRAINT "stages_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stage_teams" ADD CONSTRAINT "stage_teams_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stage_teams" ADD CONSTRAINT "stage_teams_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "stages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_team1_id_fkey" FOREIGN KEY ("team1_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_team2_id_fkey" FOREIGN KEY ("team2_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_matchup_id_stage_id_fkey" FOREIGN KEY ("matchup_id", "stage_id") REFERENCES "matchups"("id", "stage_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_referee_id_fkey" FOREIGN KEY ("referee_id") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_sides" ADD CONSTRAINT "game_sides_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_sides" ADD CONSTRAINT "game_sides_team_id_fkey" FOREIGN KEY ("team_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_game_id_side_fkey" FOREIGN KEY ("game_id", "side") REFERENCES "game_sides"("game_id", "side") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_events" ADD CONSTRAINT "game_events_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_recordings" ADD CONSTRAINT "game_recordings_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shots" ADD CONSTRAINT "shots_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shots" ADD CONSTRAINT "shots_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_devices" ADD CONSTRAINT "live_devices_live_game_id_fkey" FOREIGN KEY ("live_game_id") REFERENCES "live_games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lobby_players" ADD CONSTRAINT "lobby_players_lobby_id_fkey" FOREIGN KEY ("lobby_id") REFERENCES "lobbies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_follows" ADD CONSTRAINT "push_follows_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "push_subscriptions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_follows" ADD CONSTRAINT "push_follows_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_credentials" ADD CONSTRAINT "user_credentials_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Regeln, die Prisma nicht ausdruecken kann
ALTER TABLE "game_sides" ADD CONSTRAINT "game_sides_side_check" CHECK ("side" IN (0, 1));
ALTER TABLE "game_events" ADD CONSTRAINT "game_events_side_check" CHECK ("side" IN (0, 1));
-- Ohne stage greift der gemeinsame Fremdschluessel auf matchups nicht
ALTER TABLE "games" ADD CONSTRAINT "games_matchup_needs_stage_check" CHECK ("matchup_id" IS NULL OR "stage_id" IS NOT NULL);
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_bye_check" CHECK (NOT "is_bye" OR ("team1_id" IS NOT NULL AND "team2_id" IS NULL));
ALTER TABLE "matchups" ADD CONSTRAINT "matchups_teams_differ_check" CHECK ("team1_id" <> "team2_id");

-- AlterTable
ALTER TABLE "competitions" ADD COLUMN "starts_at" TIMESTAMPTZ(3),
ADD COLUMN "is_next" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "is_registration_open" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "info" TEXT;

-- Bisher gab es nur den Tag. 14 Uhr ist der uebliche Beginn
UPDATE "competitions" SET "starts_at" = ("date" + TIME '14:00') AT TIME ZONE 'Europe/Berlin' WHERE "date" IS NOT NULL;
ALTER TABLE "competitions" DROP COLUMN "date";

-- CreateTable
CREATE TABLE "registrations" (
    "id" UUID NOT NULL,
    "competition_id" UUID NOT NULL,
    "team_name" TEXT NOT NULL,
    "players" TEXT[],
    "logo_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "registrations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "registrations_competition_id_idx" ON "registrations"("competition_id");

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_competition_id_fkey" FOREIGN KEY ("competition_id") REFERENCES "competitions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registrations" ADD CONSTRAINT "registrations_logo_id_fkey" FOREIGN KEY ("logo_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

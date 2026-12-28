-- AlterTable
ALTER TABLE "live_games" ADD COLUMN     "live_pushed_at" TIMESTAMPTZ(3),
ADD COLUMN     "stream_pushed_at" TIMESTAMPTZ(3);

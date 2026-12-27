-- AlterTable
ALTER TABLE "teams" ADD COLUMN "winter_logo_id" UUID;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_winter_logo_id_fkey" FOREIGN KEY ("winter_logo_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

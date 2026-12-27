-- AlterTable
ALTER TABLE "competitions" ADD COLUMN "location_id" UUID;

-- AddForeignKey
ALTER TABLE "competitions" ADD CONSTRAINT "competitions_location_id_fkey" FOREIGN KEY ("location_id") REFERENCES "locations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Turnierspiele uebernehmen den Ort ihres Turniers und speichern ihn nicht mehr selbst
UPDATE "competitions" c SET "location_id" = (
    SELECT g."location_id" FROM "games" g JOIN "stages" s ON s."id" = g."stage_id"
    WHERE s."competition_id" = c."id" AND g."location_id" IS NOT NULL GROUP BY g."location_id" ORDER BY COUNT(*) DESC LIMIT 1
) WHERE c."type" = 'tournament';
UPDATE "games" g SET "location_id" = NULL FROM "stages" s, "competitions" c
    WHERE s."id" = g."stage_id" AND c."id" = s."competition_id" AND g."location_id" = c."location_id";

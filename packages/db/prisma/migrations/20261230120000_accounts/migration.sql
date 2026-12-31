-- Angemeldet wird sich mit der E-Mail. Das bisherige Admin-Konto bekommt sie beim Start aus ADMIN_EMAIL
ALTER TABLE "users" DROP COLUMN "name";

-- AlterTable
ALTER TABLE "user_credentials" ADD COLUMN     "expires_at" TIMESTAMPTZ(3);

-- CreateTable
CREATE TABLE "player_requests" (
    "user_id" UUID NOT NULL,
    "player_id" UUID,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "player_requests_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "player_requests_player_id_idx" ON "player_requests"("player_id");

-- AddForeignKey
ALTER TABLE "player_requests" ADD CONSTRAINT "player_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "player_requests" ADD CONSTRAINT "player_requests_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "players"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Admins konnten bisher alles, das heisst jetzt Super-Admin
UPDATE "user_roles" SET "role" = 'superadmin' WHERE "role" = 'admin';

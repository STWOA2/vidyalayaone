-- AlterEnum
ALTER TYPE "OtpPurpose" ADD VALUE 'parent_login';

-- DropIndex
DROP INDEX "users_username_key";

-- AlterTable
ALTER TABLE "otps" DROP COLUMN "otp",
ADD COLUMN     "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "max_attempts" INTEGER NOT NULL DEFAULT 5,
ADD COLUMN     "otp_hash" VARCHAR(64) NOT NULL,
ADD COLUMN     "school_id" TEXT;

-- AlterTable
ALTER TABLE "refresh_tokens" ADD COLUMN     "school_id" TEXT;

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "roles_school_id_name_key" ON "roles"("school_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "users_school_id_username_key" ON "users"("school_id", "username");

-- CreateIndex
CREATE UNIQUE INDEX "users_school_id_phone_key" ON "users"("school_id", "phone");

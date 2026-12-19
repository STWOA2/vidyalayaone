-- CreateEnum
CREATE TYPE "AdmissionStatus" AS ENUM ('PENDING', 'REVIEWING', 'ACCEPTING', 'ACCEPTED', 'REJECTED', 'WITHDRAWN');

-- AlterEnum
BEGIN;
CREATE TYPE "DocumentType_new" AS ENUM ('EMIRATES_ID', 'PASSPORT', 'VISA', 'BIRTH_CERTIFICATE', 'FAMILY_BOOK', 'MARK_SHEET', 'TRANSFER_CERTIFICATE', 'PREVIOUS_SCHOOL_REPORT', 'EQUIVALENCY_CERTIFICATE', 'MEDICAL_CERTIFICATE', 'VACCINATION_RECORD', 'HEALTH_CHECKUP_REPORT', 'FEE_RECEIPT', 'PHOTO', 'SIGNATURE', 'RESIDENCE_PROOF', 'OTHER');
ALTER TABLE "documents" ALTER COLUMN "type" TYPE "DocumentType_new" USING ("type"::text::"DocumentType_new");
ALTER TYPE "DocumentType" RENAME TO "DocumentType_old";
ALTER TYPE "DocumentType_new" RENAME TO "DocumentType";
DROP TYPE "DocumentType_old";
COMMIT;

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "school_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "guardians" DROP COLUMN "first_name",
DROP COLUMN "last_name",
ADD COLUMN     "emirates_id" VARCHAR(20),
ADD COLUMN     "first_name_ar" VARCHAR(100),
ADD COLUMN     "first_name_en" VARCHAR(100) NOT NULL,
ADD COLUMN     "last_name_ar" VARCHAR(100),
ADD COLUMN     "last_name_en" VARCHAR(100) NOT NULL,
ADD COLUMN     "school_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "student_guardians" ADD COLUMN     "school_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "students" DROP COLUMN "category",
DROP COLUMN "first_name",
DROP COLUMN "last_name",
DROP COLUMN "religion",
ADD COLUMN     "first_name_ar" VARCHAR(100),
ADD COLUMN     "first_name_en" VARCHAR(100) NOT NULL,
ADD COLUMN     "last_name_ar" VARCHAR(100),
ADD COLUMN     "last_name_en" VARCHAR(100) NOT NULL,
ADD COLUMN     "nationality" VARCHAR(50),
DROP COLUMN "status",
ADD COLUMN     "status" "AdmissionStatus" NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "teachers" DROP COLUMN "category",
DROP COLUMN "first_name",
DROP COLUMN "last_name",
DROP COLUMN "religion",
ADD COLUMN     "first_name_ar" VARCHAR(100),
ADD COLUMN     "first_name_en" VARCHAR(100) NOT NULL,
ADD COLUMN     "last_name_ar" VARCHAR(100),
ADD COLUMN     "last_name_en" VARCHAR(100) NOT NULL,
ADD COLUMN     "nationality" VARCHAR(50);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" TEXT NOT NULL,
    "aggregate_id" VARCHAR(255) NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMP(3),

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inbox_events" (
    "id" VARCHAR(255) NOT NULL,
    "event_type" VARCHAR(100) NOT NULL,
    "processed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "outbox_events_published_created_at_idx" ON "outbox_events"("published", "created_at");


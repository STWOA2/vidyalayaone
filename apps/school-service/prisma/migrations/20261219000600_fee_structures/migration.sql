-- Fee structures per school and academic year (amounts in AED)
CREATE TYPE "FeeSchedule" AS ENUM ('ANNUAL', 'TERM', 'MONTHLY');
CREATE TYPE "FeeCategory" AS ENUM ('TUITION', 'REGISTRATION', 'TRANSPORT', 'BOOKS', 'UNIFORM', 'ACTIVITIES', 'EXAM', 'OTHER');

CREATE TABLE "fee_structures" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "academic_year" VARCHAR(20) NOT NULL,
    "class_ids" TEXT[],
    "payment_schedule" "FeeSchedule" NOT NULL DEFAULT 'TERM',
    "notes" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT,
    "updated_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "fee_structures_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "fee_structure_items" (
    "id" TEXT NOT NULL,
    "fee_structure_id" TEXT NOT NULL,
    "category" "FeeCategory" NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "is_optional" BOOLEAN NOT NULL DEFAULT false,
    "due_date" DATE,
    "description" VARCHAR(500),
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "fee_structure_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fee_structures_school_id_academic_year_name_key" ON "fee_structures"("school_id", "academic_year", "name");
CREATE INDEX "fee_structures_school_id_academic_year_idx" ON "fee_structures"("school_id", "academic_year");
CREATE INDEX "fee_structure_items_fee_structure_id_idx" ON "fee_structure_items"("fee_structure_id");

ALTER TABLE "fee_structure_items" ADD CONSTRAINT "fee_structure_items_fee_structure_id_fkey"
    FOREIGN KEY ("fee_structure_id") REFERENCES "fee_structures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

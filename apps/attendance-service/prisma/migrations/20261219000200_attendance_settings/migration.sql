-- CreateTable
CREATE TABLE "attendance_settings" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "weekend_days" INTEGER[] DEFAULT ARRAY[0, 6]::INTEGER[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "attendance_settings_school_id_key" ON "attendance_settings"("school_id");

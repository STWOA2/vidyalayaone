-- Weekly timetables, one per section
CREATE TABLE "timetables" (
    "id" TEXT NOT NULL,
    "school_id" TEXT NOT NULL,
    "class_id" TEXT NOT NULL,
    "section_id" TEXT NOT NULL,
    "academic_year" VARCHAR(20) NOT NULL,
    "working_days" TEXT[],
    "periods" JSONB NOT NULL,
    "created_by" TEXT,
    "updated_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "timetables_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "timetable_entries" (
    "id" TEXT NOT NULL,
    "timetable_id" TEXT NOT NULL,
    "day" VARCHAR(3) NOT NULL,
    "period_id" VARCHAR(50) NOT NULL,
    "subject_id" TEXT,
    "teacher_id" TEXT,
    "room" VARCHAR(50),
    "note" VARCHAR(200),
    CONSTRAINT "timetable_entries_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "timetables_section_id_key" ON "timetables"("section_id");
CREATE INDEX "timetables_school_id_academic_year_idx" ON "timetables"("school_id", "academic_year");
CREATE UNIQUE INDEX "timetable_entries_timetable_id_day_period_id_key" ON "timetable_entries"("timetable_id", "day", "period_id");
CREATE INDEX "timetable_entries_teacher_id_idx" ON "timetable_entries"("teacher_id");

ALTER TABLE "timetable_entries" ADD CONSTRAINT "timetable_entries_timetable_id_fkey" FOREIGN KEY ("timetable_id") REFERENCES "timetables"("id") ON DELETE CASCADE ON UPDATE CASCADE;

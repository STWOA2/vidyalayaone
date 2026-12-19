-- Parent/guardian residence visa and employer details (all optional)
ALTER TABLE "guardians"
  ADD COLUMN "residence_visa_number" VARCHAR(20),
  ADD COLUMN "residence_visa_expiry" DATE,
  ADD COLUMN "employer_name" VARCHAR(255),
  ADD COLUMN "job_title" VARCHAR(100),
  ADD COLUMN "work_phone" VARCHAR(20);

-- Which of a student's parents/guardians sponsors the student's residence visa
ALTER TABLE "student_guardians" ADD COLUMN "is_visa_sponsor" BOOLEAN NOT NULL DEFAULT false;

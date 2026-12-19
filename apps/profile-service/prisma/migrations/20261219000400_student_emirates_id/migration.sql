-- Student Emirates ID (784-YYYY-NNNNNNN-C). Nullable so existing students stay valid; the API requires it for new admissions.
ALTER TABLE "students" ADD COLUMN "emirates_id" VARCHAR(20);

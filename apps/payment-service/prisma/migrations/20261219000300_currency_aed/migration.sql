-- Default currency is now AED (existing rows keep their stored currency)
ALTER TABLE "school_payments" ALTER COLUMN "currency" SET DEFAULT 'AED';

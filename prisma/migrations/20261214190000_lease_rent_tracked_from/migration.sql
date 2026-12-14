-- AlterTable
ALTER TABLE "Lease" ADD COLUMN "rentTrackedFrom" TIMESTAMP(3);

-- Existing leases: rent due before the month they were added to the app counts as paid.
UPDATE "Lease" SET "rentTrackedFrom" = date_trunc('month', "createdAt");

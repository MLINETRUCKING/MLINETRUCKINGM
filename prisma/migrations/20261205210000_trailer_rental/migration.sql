-- AlterTable
ALTER TABLE "app"."trailer" ADD COLUMN     "insuranceExpires" DATE,
ADD COLUMN     "rentMonthly" DECIMAL(10,2),
ADD COLUMN     "rentalEnds" DATE,
ADD COLUMN     "rentedFrom" TEXT;


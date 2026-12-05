-- CreateEnum
CREATE TYPE "app"."DriverType" AS ENUM ('COMPANY', 'OWNER_OPERATOR');

-- CreateEnum
CREATE TYPE "app"."PayType" AS ENUM ('PERCENT', 'PER_MILE', 'FLAT');

-- CreateEnum
CREATE TYPE "app"."PayPeriod" AS ENUM ('WEEKLY', 'BIWEEKLY');

-- CreateEnum
CREATE TYPE "app"."PayTrigger" AS ENUM ('CUSTOMER_PAID', 'DAYS_AFTER_PAPERWORK');

-- CreateEnum
CREATE TYPE "app"."Ownership" AS ENUM ('COMPANY', 'OWNER_OPERATOR', 'LEASED');

-- CreateEnum
CREATE TYPE "app"."TrailerType" AS ENUM ('DRY_VAN', 'REEFER', 'FLATBED', 'STEP_DECK', 'OTHER');

-- CreateEnum
CREATE TYPE "app"."UnitStatus" AS ENUM ('ACTIVE', 'OUT_OF_SERVICE', 'INACTIVE');

-- CreateTable
CREATE TABLE "app"."driver" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "type" "app"."DriverType" NOT NULL DEFAULT 'COMPANY',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "phone" TEXT,
    "email" TEXT,
    "address" TEXT,
    "hiredOn" DATE,
    "cdlNumber" TEXT,
    "cdlState" TEXT,
    "cdlClass" TEXT,
    "cdlExpires" DATE,
    "medicalExpires" DATE,
    "payType" "app"."PayType" NOT NULL DEFAULT 'PERCENT',
    "payRate" DECIMAL(10,3) NOT NULL DEFAULT 25,
    "payPeriod" "app"."PayPeriod" NOT NULL DEFAULT 'WEEKLY',
    "payTrigger" "app"."PayTrigger" NOT NULL DEFAULT 'CUSTOMER_PAID',
    "payTriggerDays" INTEGER,
    "escrowTarget" DECIMAL(12,2),
    "notes" TEXT,
    "userId" UUID,
    "truckId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "driver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."truck" (
    "id" UUID NOT NULL,
    "unit" TEXT NOT NULL,
    "make" TEXT,
    "model" TEXT,
    "year" INTEGER,
    "vin" TEXT,
    "plate" TEXT,
    "plateState" TEXT,
    "ownership" "app"."Ownership" NOT NULL DEFAULT 'COMPANY',
    "ownerDriverId" UUID,
    "status" "app"."UnitStatus" NOT NULL DEFAULT 'ACTIVE',
    "annualInspection" DATE,
    "registrationExpires" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "truck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."trailer" (
    "id" UUID NOT NULL,
    "unit" TEXT NOT NULL,
    "type" "app"."TrailerType" NOT NULL DEFAULT 'DRY_VAN',
    "year" INTEGER,
    "vin" TEXT,
    "plate" TEXT,
    "plateState" TEXT,
    "ownership" "app"."Ownership" NOT NULL DEFAULT 'COMPANY',
    "status" "app"."UnitStatus" NOT NULL DEFAULT 'ACTIVE',
    "annualInspection" DATE,
    "registrationExpires" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "trailer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "driver_userId_key" ON "app"."driver"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "truck_unit_key" ON "app"."truck"("unit");

-- CreateIndex
CREATE UNIQUE INDEX "trailer_unit_key" ON "app"."trailer"("unit");

-- AddForeignKey
ALTER TABLE "app"."driver" ADD CONSTRAINT "driver_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "app"."truck"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."truck" ADD CONSTRAINT "truck_ownerDriverId_fkey" FOREIGN KEY ("ownerDriverId") REFERENCES "app"."driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- CreateEnum
CREATE TYPE "app"."LoadStatus" AS ENUM ('BOOKED', 'IN_TRANSIT', 'DELIVERED', 'INVOICED', 'PAID', 'CANCELLED');

-- CreateTable
CREATE TABLE "app"."broker" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mc" TEXT,
    "dot" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "doNotUse" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "broker_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."load" (
    "id" UUID NOT NULL,
    "loadNumber" TEXT NOT NULL,
    "poNumber" TEXT,
    "brokerId" UUID,
    "driverId" UUID,
    "truckId" UUID,
    "trailerId" UUID,
    "bookedBy" TEXT,
    "lane" TEXT,
    "pickupDate" DATE,
    "deliveryDate" DATE,
    "rate" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "detention" DECIMAL(12,2),
    "extras" DECIMAL(12,2),
    "loadedMiles" INTEGER,
    "deadheadMiles" INTEGER,
    "status" "app"."LoadStatus" NOT NULL DEFAULT 'BOOKED',
    "invoicedOn" DATE,
    "paidOn" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "load_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "broker_mc_key" ON "app"."broker"("mc");

-- CreateIndex
CREATE INDEX "load_driverId_idx" ON "app"."load"("driverId");

-- CreateIndex
CREATE INDEX "load_status_idx" ON "app"."load"("status");

-- CreateIndex
CREATE INDEX "load_pickupDate_idx" ON "app"."load"("pickupDate");

-- AddForeignKey
ALTER TABLE "app"."load" ADD CONSTRAINT "load_brokerId_fkey" FOREIGN KEY ("brokerId") REFERENCES "app"."broker"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."load" ADD CONSTRAINT "load_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "app"."driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."load" ADD CONSTRAINT "load_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "app"."truck"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."load" ADD CONSTRAINT "load_trailerId_fkey" FOREIGN KEY ("trailerId") REFERENCES "app"."trailer"("id") ON DELETE SET NULL ON UPDATE CASCADE;


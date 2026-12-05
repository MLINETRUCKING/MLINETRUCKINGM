-- CreateTable
CREATE TABLE "app"."expense" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "vendor" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "truckId" UUID,
    "driverId" UUID,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."fuel_purchase" (
    "id" UUID NOT NULL,
    "date" DATE NOT NULL,
    "truckId" UUID,
    "driverId" UUID,
    "location" TEXT,
    "state" TEXT,
    "gallons" DECIMAL(10,3) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "odometer" INTEGER,
    "reefer" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fuel_purchase_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expense_date_idx" ON "app"."expense"("date");

-- CreateIndex
CREATE INDEX "fuel_purchase_truckId_date_idx" ON "app"."fuel_purchase"("truckId", "date");

-- AddForeignKey
ALTER TABLE "app"."expense" ADD CONSTRAINT "expense_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "app"."truck"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."expense" ADD CONSTRAINT "expense_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "app"."driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."fuel_purchase" ADD CONSTRAINT "fuel_purchase_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "app"."truck"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."fuel_purchase" ADD CONSTRAINT "fuel_purchase_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "app"."driver"("id") ON DELETE SET NULL ON UPDATE CASCADE;


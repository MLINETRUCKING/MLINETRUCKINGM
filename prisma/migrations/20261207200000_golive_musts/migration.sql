-- AlterTable
ALTER TABLE "app"."broker" ADD COLUMN     "billingAddress" TEXT;

-- AlterTable
ALTER TABLE "app"."load" ADD COLUMN     "invoiceNumber" TEXT;

-- CreateTable
CREATE TABLE "app"."company" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL DEFAULT 'M-Line Link Operation',
    "address" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "mc" TEXT,
    "dot" TEXT,
    "ein" TEXT,
    "paymentTerms" TEXT DEFAULT 'Net 30',
    "remitNotes" TEXT,
    "invoicePrefix" TEXT NOT NULL DEFAULT 'INV-',
    "nextInvoice" INTEGER NOT NULL DEFAULT 1001,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "company_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."driver_deduction" (
    "id" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "frequency" TEXT NOT NULL DEFAULT 'PERIOD',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "driver_deduction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "driver_deduction_driverId_idx" ON "app"."driver_deduction"("driverId");

-- CreateIndex
CREATE UNIQUE INDEX "load_invoiceNumber_key" ON "app"."load"("invoiceNumber");

-- AddForeignKey
ALTER TABLE "app"."driver_deduction" ADD CONSTRAINT "driver_deduction_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "app"."driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;


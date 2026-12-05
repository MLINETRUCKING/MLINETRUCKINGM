-- CreateEnum
CREATE TYPE "app"."SettlementStatus" AS ENUM ('DRAFT', 'APPROVED', 'PAID');

-- AlterTable
ALTER TABLE "app"."load" ADD COLUMN     "settlementId" UUID;

-- CreateTable
CREATE TABLE "app"."settlement" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "driverId" UUID NOT NULL,
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "payDate" DATE,
    "status" "app"."SettlementStatus" NOT NULL DEFAULT 'DRAFT',
    "gross" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "driverPay" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "deductions" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "net" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "terms" TEXT NOT NULL,
    "notes" TEXT,
    "approvedAt" TIMESTAMP(3),
    "paidAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "settlement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."settlement_line" (
    "id" UUID NOT NULL,
    "settlementId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "description" TEXT,
    "date" DATE,
    "amount" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "settlement_line_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "settlement_driverId_idx" ON "app"."settlement"("driverId");

-- CreateIndex
CREATE UNIQUE INDEX "settlement_number_key" ON "app"."settlement"("number");

-- CreateIndex
CREATE INDEX "settlement_line_settlementId_idx" ON "app"."settlement_line"("settlementId");

-- AddForeignKey
ALTER TABLE "app"."load" ADD CONSTRAINT "load_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "app"."settlement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."settlement" ADD CONSTRAINT "settlement_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "app"."driver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."settlement_line" ADD CONSTRAINT "settlement_line_settlementId_fkey" FOREIGN KEY ("settlementId") REFERENCES "app"."settlement"("id") ON DELETE CASCADE ON UPDATE CASCADE;


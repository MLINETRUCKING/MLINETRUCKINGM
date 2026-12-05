-- CreateEnum
CREATE TYPE "app"."Subject" AS ENUM ('DRIVER', 'TRUCK', 'TRAILER', 'COMPANY');

-- CreateTable
CREATE TABLE "app"."compliance_item" (
    "id" UUID NOT NULL,
    "subject" "app"."Subject" NOT NULL,
    "kind" TEXT NOT NULL,
    "driverId" UUID,
    "truckId" UUID,
    "trailerId" UUID,
    "dueDate" DATE NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "compliance_item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."document" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA,
    "storageKey" TEXT,
    "itemId" UUID,
    "uploadedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "compliance_item_dueDate_idx" ON "app"."compliance_item"("dueDate");

-- CreateIndex
CREATE INDEX "document_itemId_idx" ON "app"."document"("itemId");

-- AddForeignKey
ALTER TABLE "app"."compliance_item" ADD CONSTRAINT "compliance_item_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "app"."driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."compliance_item" ADD CONSTRAINT "compliance_item_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "app"."truck"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."compliance_item" ADD CONSTRAINT "compliance_item_trailerId_fkey" FOREIGN KEY ("trailerId") REFERENCES "app"."trailer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."document" ADD CONSTRAINT "document_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "app"."compliance_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;


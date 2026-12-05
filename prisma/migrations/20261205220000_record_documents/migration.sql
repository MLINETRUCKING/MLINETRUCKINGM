-- AlterTable
ALTER TABLE "app"."document" ADD COLUMN     "category" TEXT,
ADD COLUMN     "driverId" UUID,
ADD COLUMN     "groupId" UUID,
ADD COLUMN     "note" TEXT,
ADD COLUMN     "title" TEXT,
ADD COLUMN     "trailerId" UUID,
ADD COLUMN     "truckId" UUID,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- CreateIndex
CREATE INDEX "document_driverId_idx" ON "app"."document"("driverId");

-- CreateIndex
CREATE INDEX "document_truckId_idx" ON "app"."document"("truckId");

-- CreateIndex
CREATE INDEX "document_trailerId_idx" ON "app"."document"("trailerId");

-- CreateIndex
CREATE INDEX "document_groupId_idx" ON "app"."document"("groupId");

-- AddForeignKey
ALTER TABLE "app"."document" ADD CONSTRAINT "document_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "app"."driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."document" ADD CONSTRAINT "document_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "app"."truck"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."document" ADD CONSTRAINT "document_trailerId_fkey" FOREIGN KEY ("trailerId") REFERENCES "app"."trailer"("id") ON DELETE CASCADE ON UPDATE CASCADE;


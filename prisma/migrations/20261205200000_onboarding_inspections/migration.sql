-- CreateEnum
CREATE TYPE "app"."DriverStage" AS ENUM ('APPLICANT', 'ONBOARDING', 'ACTIVE', 'OFFBOARDING', 'TERMINATED');

-- AlterTable
ALTER TABLE "app"."driver" ADD COLUMN     "stage" "app"."DriverStage" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "terminatedOn" DATE,
ADD COLUMN     "terminationReason" TEXT;

-- AlterTable
ALTER TABLE "app"."document" ADD COLUMN     "inspectionId" UUID,
ADD COLUMN     "taskId" UUID;

-- CreateTable
CREATE TABLE "app"."driver_task" (
    "id" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "phase" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "doneOn" DATE,
    "expiresOn" DATE,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "driver_task_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."inspection" (
    "id" UUID NOT NULL,
    "truckId" UUID,
    "trailerId" UUID,
    "date" DATE NOT NULL,
    "type" TEXT NOT NULL,
    "result" TEXT NOT NULL,
    "level" TEXT,
    "location" TEXT,
    "inspector" TEXT,
    "reportNo" TEXT,
    "defects" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "inspection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "driver_task_driverId_phase_key_key" ON "app"."driver_task"("driverId", "phase", "key");

-- CreateIndex
CREATE INDEX "inspection_truckId_date_idx" ON "app"."inspection"("truckId", "date");

-- CreateIndex
CREATE INDEX "inspection_trailerId_date_idx" ON "app"."inspection"("trailerId", "date");

-- AddForeignKey
ALTER TABLE "app"."document" ADD CONSTRAINT "document_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "app"."driver_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."document" ADD CONSTRAINT "document_inspectionId_fkey" FOREIGN KEY ("inspectionId") REFERENCES "app"."inspection"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."driver_task" ADD CONSTRAINT "driver_task_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "app"."driver"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."inspection" ADD CONSTRAINT "inspection_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "app"."truck"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "app"."inspection" ADD CONSTRAINT "inspection_trailerId_fkey" FOREIGN KEY ("trailerId") REFERENCES "app"."trailer"("id") ON DELETE CASCADE ON UPDATE CASCADE;


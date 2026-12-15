-- CreateTable
CREATE TABLE "app"."ifta_miles" (
    "id" UUID NOT NULL,
    "quarter" TEXT NOT NULL,
    "truckId" UUID,
    "state" TEXT NOT NULL,
    "miles" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ifta_miles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app"."ifta_rate" (
    "quarter" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "rate" DECIMAL(8,4) NOT NULL,

    CONSTRAINT "ifta_rate_pkey" PRIMARY KEY ("quarter","state")
);

-- CreateIndex
CREATE INDEX "ifta_miles_quarter_idx" ON "app"."ifta_miles"("quarter");

-- AddForeignKey
ALTER TABLE "app"."ifta_miles" ADD CONSTRAINT "ifta_miles_truckId_fkey" FOREIGN KEY ("truckId") REFERENCES "app"."truck"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- AlterTable
ALTER TABLE "app"."load" ADD COLUMN     "deliveryCity" TEXT,
ADD COLUMN     "deliveryState" TEXT,
ADD COLUMN     "pickupCity" TEXT,
ADD COLUMN     "pickupState" TEXT;


-- Backfill states from old "OH-PA" style lanes; cities stay empty until entered.
UPDATE "app"."load"
SET "pickupState" = upper(split_part("lane", '-', 1)),
    "deliveryState" = upper(split_part("lane", '-', 2))
WHERE "lane" ~* '^\s*[A-Z]{2}\s*-\s*[A-Z]{2}\s*$';
UPDATE "app"."load" SET "pickupState" = trim("pickupState"), "deliveryState" = trim("deliveryState") WHERE "pickupState" IS NOT NULL;

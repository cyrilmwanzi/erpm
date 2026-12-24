-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "PreorderProductionRouting" AS ENUM ('AUTO_ON_SUBMIT', 'AUTO_AFTER_DEPOSIT', 'MANUAL_PUSH');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- AlterTable
ALTER TABLE "fulfillment_settings"
  ADD COLUMN IF NOT EXISTS "preorderProductionRouting" "PreorderProductionRouting" NOT NULL DEFAULT 'AUTO_ON_SUBMIT',
  ADD COLUMN IF NOT EXISTS "requireFullPaymentForPickup" BOOLEAN NOT NULL DEFAULT true;

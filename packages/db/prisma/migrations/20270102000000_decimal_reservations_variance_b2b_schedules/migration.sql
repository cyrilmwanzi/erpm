-- Additive migration: decimal production reservations, consumption variance,
-- and recurring B2B production schedules.

-- 1. Production material reservation decimal & unit fields
ALTER TABLE "production_material_reservation"
  ADD COLUMN IF NOT EXISTS "unitId" TEXT,
  ADD COLUMN IF NOT EXISTS "conversionFactorDecimal" DECIMAL(18, 6),
  ADD COLUMN IF NOT EXISTS "requiredBaseQtyDecimal" DECIMAL(18, 6),
  ADD COLUMN IF NOT EXISTS "scrapAllowanceQtyDecimal" DECIMAL(18, 6),
  ADD COLUMN IF NOT EXISTS "reservedBaseQtyDecimal" DECIMAL(18, 6),
  ADD COLUMN IF NOT EXISTS "issuedBaseQtyDecimal" DECIMAL(18, 6);

UPDATE "production_material_reservation"
SET
  "requiredBaseQtyDecimal" = COALESCE("requiredBaseQtyDecimal", "requiredBaseQty"),
  "scrapAllowanceQtyDecimal" = COALESCE("scrapAllowanceQtyDecimal", "scrapAllowanceQty"),
  "reservedBaseQtyDecimal" = COALESCE("reservedBaseQtyDecimal", "reservedBaseQty"),
  "issuedBaseQtyDecimal" = COALESCE("issuedBaseQtyDecimal", "issuedBaseQty");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'production_material_reservation_unitId_fkey'
  ) THEN
    ALTER TABLE "production_material_reservation"
      ADD CONSTRAINT "production_material_reservation_unitId_fkey"
      FOREIGN KEY ("unitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 2. Production consumption variance fields
ALTER TABLE "production_consumption"
  ADD COLUMN IF NOT EXISTS "plannedBaseQtyDecimal" DECIMAL(18, 6),
  ADD COLUMN IF NOT EXISTS "varianceBaseQtyDecimal" DECIMAL(18, 6),
  ADD COLUMN IF NOT EXISTS "variancePercent" DECIMAL(9, 4),
  ADD COLUMN IF NOT EXISTS "varianceCostCents" INTEGER,
  ADD COLUMN IF NOT EXISTS "varianceReason" TEXT;

UPDATE "production_consumption"
SET "consumedBaseQtyDecimal" = COALESCE("consumedBaseQtyDecimal", "consumedBaseQty");

-- 3. Recurring B2B production schedule enums
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'B2BScheduleStatus') THEN
    CREATE TYPE "B2BScheduleStatus" AS ENUM ('ACTIVE', 'PAUSED', 'ENDED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'B2BScheduleRunStatus') THEN
    CREATE TYPE "B2BScheduleRunStatus" AS ENUM ('GENERATED', 'BLOCKED_SHORTAGE', 'SKIPPED', 'COMPLETED', 'FAILED');
  END IF;
END $$;

-- 4. B2B Production Schedule tables
CREATE TABLE IF NOT EXISTS "b2b_production_schedule" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "code" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "customerId" TEXT NOT NULL,
  "locationId" TEXT NOT NULL,
  "workflowProfileId" TEXT,
  "status" "B2BScheduleStatus" NOT NULL DEFAULT 'ACTIVE',
  "daysOfWeek" INTEGER[] NOT NULL DEFAULT ARRAY[]::INTEGER[],
  "intervalWeeks" INTEGER NOT NULL DEFAULT 1,
  "timezone" TEXT NOT NULL DEFAULT 'UTC',
  "cutoffTime" TEXT NOT NULL DEFAULT '14:00',
  "targetReadyTime" TEXT NOT NULL DEFAULT '06:00',
  "leadHours" INTEGER NOT NULL DEFAULT 12,
  "autoCreateBatches" BOOLEAN NOT NULL DEFAULT true,
  "autoRetryOnRestock" BOOLEAN NOT NULL DEFAULT false,
  "priority" "ProductionPriority" NOT NULL DEFAULT 'NORMAL',
  "startsOn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "endsOn" TIMESTAMP(3),
  "nextRunDate" TIMESTAMP(3),
  "lastGeneratedAt" TIMESTAMP(3),
  "notes" TEXT,
  "createdByUserId" TEXT,
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "b2b_production_schedule_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "b2b_production_schedule_organizationId_code_key"
  ON "b2b_production_schedule"("organizationId", "code");
CREATE INDEX IF NOT EXISTS "b2b_production_schedule_organizationId_status_nextRunDate_idx"
  ON "b2b_production_schedule"("organizationId", "status", "nextRunDate");
CREATE INDEX IF NOT EXISTS "b2b_production_schedule_organizationId_customerId_idx"
  ON "b2b_production_schedule"("organizationId", "customerId");
CREATE INDEX IF NOT EXISTS "b2b_production_schedule_organizationId_locationId_idx"
  ON "b2b_production_schedule"("organizationId", "locationId");

CREATE TABLE IF NOT EXISTS "b2b_production_schedule_line" (
  "id" TEXT NOT NULL,
  "scheduleId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "bomId" TEXT,
  "unitId" TEXT,
  "conversionFactorDecimal" DECIMAL(18, 6),
  "quantityDecimal" DECIMAL(18, 6) NOT NULL,
  "baseQuantityDecimal" DECIMAL(18, 6) NOT NULL,
  "unitPriceCentsOverride" INTEGER,
  "notes" TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "b2b_production_schedule_line_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "b2b_production_schedule_line_scheduleId_idx"
  ON "b2b_production_schedule_line"("scheduleId");
CREATE INDEX IF NOT EXISTS "b2b_production_schedule_line_itemId_idx"
  ON "b2b_production_schedule_line"("itemId");

CREATE TABLE IF NOT EXISTS "b2b_production_schedule_run" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "scheduleId" TEXT NOT NULL,
  "scheduledForDate" TEXT NOT NULL,
  "status" "B2BScheduleRunStatus" NOT NULL DEFAULT 'GENERATED',
  "orderId" TEXT,
  "productionBatchId" TEXT,
  "shortageSnapshot" JSONB,
  "errorMessage" TEXT,
  "attemptCount" INTEGER NOT NULL DEFAULT 1,
  "triggeredByUserId" TEXT,
  "lastAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "b2b_production_schedule_run_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "b2b_production_schedule_run_scheduleId_scheduledForDate_key"
  ON "b2b_production_schedule_run"("scheduleId", "scheduledForDate");
CREATE INDEX IF NOT EXISTS "b2b_production_schedule_run_organizationId_status_scheduledForDate_idx"
  ON "b2b_production_schedule_run"("organizationId", "status", "scheduledForDate");
CREATE INDEX IF NOT EXISTS "b2b_production_schedule_run_organizationId_orderId_idx"
  ON "b2b_production_schedule_run"("organizationId", "orderId");
CREATE INDEX IF NOT EXISTS "b2b_production_schedule_run_organizationId_productionBatchId_idx"
  ON "b2b_production_schedule_run"("organizationId", "productionBatchId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_organizationId_fkey') THEN
    ALTER TABLE "b2b_production_schedule" ADD CONSTRAINT "b2b_production_schedule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_customerId_fkey') THEN
    ALTER TABLE "b2b_production_schedule" ADD CONSTRAINT "b2b_production_schedule_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_locationId_fkey') THEN
    ALTER TABLE "b2b_production_schedule" ADD CONSTRAINT "b2b_production_schedule_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_workflowProfileId_fkey') THEN
    ALTER TABLE "b2b_production_schedule" ADD CONSTRAINT "b2b_production_schedule_workflowProfileId_fkey" FOREIGN KEY ("workflowProfileId") REFERENCES "product_workflow_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_line_scheduleId_fkey') THEN
    ALTER TABLE "b2b_production_schedule_line" ADD CONSTRAINT "b2b_production_schedule_line_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "b2b_production_schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_line_itemId_fkey') THEN
    ALTER TABLE "b2b_production_schedule_line" ADD CONSTRAINT "b2b_production_schedule_line_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_line_bomId_fkey') THEN
    ALTER TABLE "b2b_production_schedule_line" ADD CONSTRAINT "b2b_production_schedule_line_bomId_fkey" FOREIGN KEY ("bomId") REFERENCES "bill_of_material"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_line_unitId_fkey') THEN
    ALTER TABLE "b2b_production_schedule_line" ADD CONSTRAINT "b2b_production_schedule_line_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_run_organizationId_fkey') THEN
    ALTER TABLE "b2b_production_schedule_run" ADD CONSTRAINT "b2b_production_schedule_run_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_run_scheduleId_fkey') THEN
    ALTER TABLE "b2b_production_schedule_run" ADD CONSTRAINT "b2b_production_schedule_run_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "b2b_production_schedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_run_orderId_fkey') THEN
    ALTER TABLE "b2b_production_schedule_run" ADD CONSTRAINT "b2b_production_schedule_run_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "sales_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'b2b_production_schedule_run_productionBatchId_fkey') THEN
    ALTER TABLE "b2b_production_schedule_run" ADD CONSTRAINT "b2b_production_schedule_run_productionBatchId_fkey" FOREIGN KEY ("productionBatchId") REFERENCES "production_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- Extend StockTransferStatus enum for partial dispatch, partial receive, and variance resolution
ALTER TYPE "StockTransferStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_DISPATCHED';
ALTER TYPE "StockTransferStatus" ADD VALUE IF NOT EXISTS 'PARTIALLY_RECEIVED';
ALTER TYPE "StockTransferStatus" ADD VALUE IF NOT EXISTS 'RECEIVED_WITH_VARIANCE';

-- Create new transfer request, priority, and variance reason enums
DO $$ BEGIN
    CREATE TYPE "StockTransferRequestStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'CONVERTED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "TransferPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "TransferVarianceReason" AS ENUM ('NONE', 'SHORT_SHIPPED', 'DAMAGED_IN_TRANSIT', 'EXPIRED_ON_ARRIVAL', 'MISPICKED', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Create stock_transfer_request table
CREATE TABLE IF NOT EXISTS "stock_transfer_request" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "requestNumber" TEXT NOT NULL,
    "fromLocationId" TEXT NOT NULL,
    "toLocationId" TEXT NOT NULL,
    "departmentId" TEXT,
    "status" "StockTransferRequestStatus" NOT NULL DEFAULT 'DRAFT',
    "priority" "TransferPriority" NOT NULL DEFAULT 'NORMAL',
    "neededByAt" TIMESTAMP(3),
    "reason" TEXT,
    "notes" TEXT,
    "requestedByUserId" TEXT,
    "submittedByUserId" TEXT,
    "submittedAt" TIMESTAMP(3),
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "decisionNote" TEXT,
    "cancelledByUserId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancellationReason" TEXT,
    "convertedTransferId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_transfer_request_pkey" PRIMARY KEY ("id")
);

-- Create stock_transfer_request_line table
CREATE TABLE IF NOT EXISTS "stock_transfer_request_line" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "transferRequestId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "requestedQty" INTEGER NOT NULL,
    "approvedQty" INTEGER,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "stock_transfer_request_line_pkey" PRIMARY KEY ("id")
);

-- Extend stock_transfer table
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "transferRequestId" TEXT;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "priority" "TransferPriority" NOT NULL DEFAULT 'NORMAL';
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "isStockReserved" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "reservedAt" TIMESTAMP(3);
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "packingNotes" TEXT;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "carrierName" TEXT;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "vehicleNumber" TEXT;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "trackingNumber" TEXT;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "sealNumber" TEXT;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "packageCount" INTEGER;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "totalWeightKg" DOUBLE PRECISION;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "closedAt" TIMESTAMP(3);
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "cancelledByUserId" TEXT;
ALTER TABLE "stock_transfer" ADD COLUMN IF NOT EXISTS "cancellationReason" TEXT;

-- Extend stock_transfer_line table
ALTER TABLE "stock_transfer_line" ADD COLUMN IF NOT EXISTS "requestedQty" INTEGER;
ALTER TABLE "stock_transfer_line" ADD COLUMN IF NOT EXISTS "approvedQty" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "stock_transfer_line" ADD COLUMN IF NOT EXISTS "reservedQty" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "stock_transfer_line" ADD COLUMN IF NOT EXISTS "dispatchedQty" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "stock_transfer_line" ADD COLUMN IF NOT EXISTS "receivedQty" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "stock_transfer_line" ADD COLUMN IF NOT EXISTS "damagedOrLostQty" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "stock_transfer_line" ADD COLUMN IF NOT EXISTS "varianceReason" "TransferVarianceReason" NOT NULL DEFAULT 'NONE';
ALTER TABLE "stock_transfer_line" ADD COLUMN IF NOT EXISTS "varianceNotes" TEXT;
ALTER TABLE "stock_transfer_line" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- Backfill existing stock_transfer_line rows consistently
UPDATE "stock_transfer_line"
SET "approvedQty" = "quantity"
WHERE "approvedQty" = 0 AND "quantity" > 0;

UPDATE "stock_transfer_line" stl
SET
    "dispatchedQty" = CASE WHEN st."status" IN ('IN_TRANSIT', 'RECEIVED') THEN stl."quantity" ELSE stl."dispatchedQty" END,
    "receivedQty" = CASE WHEN st."status" = 'RECEIVED' THEN stl."quantity" ELSE stl."receivedQty" END
FROM "stock_transfer" st
WHERE stl."stockTransferId" = st."id";

-- Indexes
CREATE UNIQUE INDEX IF NOT EXISTS "stock_transfer_request_organizationId_requestNumber_key" ON "stock_transfer_request"("organizationId", "requestNumber");
CREATE INDEX IF NOT EXISTS "stock_transfer_request_organizationId_status_idx" ON "stock_transfer_request"("organizationId", "status");
CREATE INDEX IF NOT EXISTS "stock_transfer_request_organizationId_fromLocationId_toLocationId_idx" ON "stock_transfer_request"("organizationId", "fromLocationId", "toLocationId");
CREATE INDEX IF NOT EXISTS "stock_transfer_request_organizationId_status_submittedAt_idx" ON "stock_transfer_request"("organizationId", "status", "submittedAt");

CREATE UNIQUE INDEX IF NOT EXISTS "stock_transfer_request_line_transferRequestId_itemId_key" ON "stock_transfer_request_line"("transferRequestId", "itemId");
CREATE INDEX IF NOT EXISTS "stock_transfer_request_line_organizationId_transferRequestId_idx" ON "stock_transfer_request_line"("organizationId", "transferRequestId");

CREATE INDEX IF NOT EXISTS "stock_transfer_organizationId_transferRequestId_idx" ON "stock_transfer"("organizationId", "transferRequestId");

-- Foreign Keys
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_transfer_request_organizationId_fkey') THEN
        ALTER TABLE "stock_transfer_request" ADD CONSTRAINT "stock_transfer_request_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_transfer_request_fromLocationId_fkey') THEN
        ALTER TABLE "stock_transfer_request" ADD CONSTRAINT "stock_transfer_request_fromLocationId_fkey" FOREIGN KEY ("fromLocationId") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_transfer_request_toLocationId_fkey') THEN
        ALTER TABLE "stock_transfer_request" ADD CONSTRAINT "stock_transfer_request_toLocationId_fkey" FOREIGN KEY ("toLocationId") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_transfer_request_departmentId_fkey') THEN
        ALTER TABLE "stock_transfer_request" ADD CONSTRAINT "stock_transfer_request_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_transfer_request_line_organizationId_fkey') THEN
        ALTER TABLE "stock_transfer_request_line" ADD CONSTRAINT "stock_transfer_request_line_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_transfer_request_line_transferRequestId_fkey') THEN
        ALTER TABLE "stock_transfer_request_line" ADD CONSTRAINT "stock_transfer_request_line_transferRequestId_fkey" FOREIGN KEY ("transferRequestId") REFERENCES "stock_transfer_request"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_transfer_request_line_itemId_fkey') THEN
        ALTER TABLE "stock_transfer_request_line" ADD CONSTRAINT "stock_transfer_request_line_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'stock_transfer_transferRequestId_fkey') THEN
        ALTER TABLE "stock_transfer" ADD CONSTRAINT "stock_transfer_transferRequestId_fkey" FOREIGN KEY ("transferRequestId") REFERENCES "stock_transfer_request"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

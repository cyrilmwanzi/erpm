-- CreateEnum
CREATE TYPE "UnitDimension" AS ENUM ('COUNT', 'WEIGHT', 'VOLUME', 'LENGTH', 'AREA', 'TIME', 'PACK');

-- CreateEnum
CREATE TYPE "RepackOrderStatus" AS ENUM ('DRAFT', 'POSTED', 'CANCELLED');

-- AlterEnum
ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'REPACK_OUT';
ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'REPACK_IN';
ALTER TYPE "StockMovementType" ADD VALUE IF NOT EXISTS 'CONVERSION_LOSS';

-- CreateTable
CREATE TABLE "unit_of_measure" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "dimension" "UnitDimension" NOT NULL DEFAULT 'COUNT',
    "allowDecimals" BOOLEAN NOT NULL DEFAULT false,
    "decimalPlaces" INTEGER NOT NULL DEFAULT 0,
    "isBaseForDimension" BOOLEAN NOT NULL DEFAULT false,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unit_of_measure_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unit_conversion" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fromUnitId" TEXT NOT NULL,
    "toUnitId" TEXT NOT NULL,
    "factor" DECIMAL(18,6) NOT NULL,
    "isExact" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "unit_conversion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repack_order" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "repackNumber" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "status" "RepackOrderStatus" NOT NULL DEFAULT 'DRAFT',
    "sourceItemId" TEXT NOT NULL,
    "sourcePackId" TEXT,
    "sourceUnitId" TEXT,
    "sourceLotId" TEXT,
    "sourceQtyDecimal" DECIMAL(18,6) NOT NULL,
    "sourceBaseQtyDecimal" DECIMAL(18,6) NOT NULL,
    "sourceUnitCostCents" INTEGER NOT NULL DEFAULT 0,
    "sourceTotalCostCents" INTEGER NOT NULL DEFAULT 0,
    "lossBaseQtyDecimal" DECIMAL(18,6) NOT NULL DEFAULT 0,
    "lossReasonCode" TEXT,
    "lossCostCents" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "postedAt" TIMESTAMP(3),
    "postedByUserId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledByUserId" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "repack_order_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "repack_order_line" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "repackOrderId" TEXT NOT NULL,
    "targetItemId" TEXT NOT NULL,
    "targetPackId" TEXT,
    "targetUnitId" TEXT,
    "targetLotId" TEXT,
    "targetLotNumber" TEXT,
    "expectedQtyDecimal" DECIMAL(18,6) NOT NULL,
    "actualQtyDecimal" DECIMAL(18,6) NOT NULL,
    "conversionFactorDecimal" DECIMAL(18,6) NOT NULL DEFAULT 1,
    "baseEquivalentDecimal" DECIMAL(18,6) NOT NULL,
    "allocatedCostCents" INTEGER NOT NULL DEFAULT 0,
    "unitCostCents" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "repack_order_line_pkey" PRIMARY KEY ("id")
);

-- AlterTable: item
ALTER TABLE "item"
  ADD COLUMN IF NOT EXISTS "baseUnitId" TEXT,
  ADD COLUMN IF NOT EXISTS "defaultPurchaseUnitId" TEXT,
  ADD COLUMN IF NOT EXISTS "defaultSalesUnitId" TEXT,
  ADD COLUMN IF NOT EXISTS "defaultProductionUnitId" TEXT;

-- AlterTable: stock_balance
ALTER TABLE "stock_balance"
  ADD COLUMN IF NOT EXISTS "onHandQtyDecimal" DECIMAL(18,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "reservedQtyDecimal" DECIMAL(18,6) NOT NULL DEFAULT 0;

UPDATE "stock_balance" SET "onHandQtyDecimal" = "onHandQty", "reservedQtyDecimal" = "reservedQty";

-- AlterTable: stock_movement
ALTER TABLE "stock_movement"
  ADD COLUMN IF NOT EXISTS "quantityDeltaDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "balanceAfterDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "enteredQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "unitId" TEXT,
  ADD COLUMN IF NOT EXISTS "unitCode" TEXT;

-- AlterTable: purchase_order_line
ALTER TABLE "purchase_order_line"
  ADD COLUMN IF NOT EXISTS "unitId" TEXT,
  ADD COLUMN IF NOT EXISTS "conversionFactorDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "orderedQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "orderedBaseQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "receivedBaseQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "acceptedBaseQtyDecimal" DECIMAL(18,6);

-- AlterTable: goods_receipt_line
ALTER TABLE "goods_receipt_line"
  ADD COLUMN IF NOT EXISTS "unitId" TEXT,
  ADD COLUMN IF NOT EXISTS "conversionFactorDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "packQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "looseBaseQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "receivedBaseQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "acceptedBaseQtyDecimal" DECIMAL(18,6);

-- AlterTable: stock_lot
ALTER TABLE "stock_lot"
  ADD COLUMN IF NOT EXISTS "onHandQtyDecimal" DECIMAL(18,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "quarantinedQtyDecimal" DECIMAL(18,6) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "parentLotId" TEXT;

UPDATE "stock_lot" SET "onHandQtyDecimal" = "onHandQty", "quarantinedQtyDecimal" = "quarantinedQty";

-- AlterTable: item_pack
ALTER TABLE "item_pack"
  ALTER COLUMN "unitOfMeasure" SET DEFAULT 'unit',
  ADD COLUMN IF NOT EXISTS "unitId" TEXT,
  ADD COLUMN IF NOT EXISTS "conversionFactorDecimal" DECIMAL(18,6) NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS "allowDecimals" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "minOrderQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "stepQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "isProducible" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "isConsumable" BOOLEAN NOT NULL DEFAULT true;

UPDATE "item_pack" SET "conversionFactorDecimal" = GREATEST(1, "unitsPerPack");

-- AlterTable: sales_order_line
ALTER TABLE "sales_order_line"
  ADD COLUMN IF NOT EXISTS "unitId" TEXT,
  ADD COLUMN IF NOT EXISTS "conversionFactorDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "quantityDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "orderedBaseQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "priceSource" TEXT;

-- AlterTable: bom_line
ALTER TABLE "bom_line"
  ADD COLUMN IF NOT EXISTS "unitId" TEXT,
  ADD COLUMN IF NOT EXISTS "conversionFactorDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "quantityDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "baseQuantityDecimal" DECIMAL(18,6);

-- AlterTable: production_batch
ALTER TABLE "production_batch"
  ADD COLUMN IF NOT EXISTS "outputUnitId" TEXT,
  ADD COLUMN IF NOT EXISTS "outputConversionFactorDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "plannedOutputQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "actualOutputQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "scrapQtyDecimal" DECIMAL(18,6);

-- AlterTable: production_consumption
ALTER TABLE "production_consumption"
  ADD COLUMN IF NOT EXISTS "unitId" TEXT,
  ADD COLUMN IF NOT EXISTS "conversionFactorDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "consumedQtyDecimal" DECIMAL(18,6),
  ADD COLUMN IF NOT EXISTS "consumedBaseQtyDecimal" DECIMAL(18,6);

-- CreateIndexes
CREATE UNIQUE INDEX "unit_of_measure_organizationId_code_key" ON "unit_of_measure"("organizationId", "code");
CREATE INDEX "unit_of_measure_organizationId_dimension_isActive_idx" ON "unit_of_measure"("organizationId", "dimension", "isActive");
CREATE UNIQUE INDEX "unit_conversion_organizationId_fromUnitId_toUnitId_key" ON "unit_conversion"("organizationId", "fromUnitId", "toUnitId");
CREATE INDEX "unit_conversion_organizationId_isActive_idx" ON "unit_conversion"("organizationId", "isActive");
CREATE UNIQUE INDEX "repack_order_organizationId_repackNumber_key" ON "repack_order"("organizationId", "repackNumber");
CREATE INDEX "repack_order_organizationId_locationId_status_idx" ON "repack_order"("organizationId", "locationId", "status");
CREATE INDEX "repack_order_organizationId_sourceItemId_idx" ON "repack_order"("organizationId", "sourceItemId");
CREATE INDEX "repack_order_line_organizationId_repackOrderId_idx" ON "repack_order_line"("organizationId", "repackOrderId");
CREATE INDEX "repack_order_line_organizationId_targetItemId_idx" ON "repack_order_line"("organizationId", "targetItemId");

-- AddForeignKeys
ALTER TABLE "unit_of_measure" ADD CONSTRAINT "unit_of_measure_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "unit_conversion" ADD CONSTRAINT "unit_conversion_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "unit_conversion" ADD CONSTRAINT "unit_conversion_fromUnitId_fkey" FOREIGN KEY ("fromUnitId") REFERENCES "unit_of_measure"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "unit_conversion" ADD CONSTRAINT "unit_conversion_toUnitId_fkey" FOREIGN KEY ("toUnitId") REFERENCES "unit_of_measure"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "item" ADD CONSTRAINT "item_baseUnitId_fkey" FOREIGN KEY ("baseUnitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "item" ADD CONSTRAINT "item_defaultPurchaseUnitId_fkey" FOREIGN KEY ("defaultPurchaseUnitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "item" ADD CONSTRAINT "item_defaultSalesUnitId_fkey" FOREIGN KEY ("defaultSalesUnitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "item" ADD CONSTRAINT "item_defaultProductionUnitId_fkey" FOREIGN KEY ("defaultProductionUnitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "item_pack" ADD CONSTRAINT "item_pack_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "stock_lot" ADD CONSTRAINT "stock_lot_parentLotId_fkey" FOREIGN KEY ("parentLotId") REFERENCES "stock_lot"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "purchase_order_line" ADD CONSTRAINT "purchase_order_line_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "goods_receipt_line" ADD CONSTRAINT "goods_receipt_line_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "sales_order_line" ADD CONSTRAINT "sales_order_line_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "bom_line" ADD CONSTRAINT "bom_line_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "production_batch" ADD CONSTRAINT "production_batch_outputUnitId_fkey" FOREIGN KEY ("outputUnitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "production_consumption" ADD CONSTRAINT "production_consumption_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "repack_order" ADD CONSTRAINT "repack_order_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "repack_order" ADD CONSTRAINT "repack_order_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "repack_order" ADD CONSTRAINT "repack_order_sourceItemId_fkey" FOREIGN KEY ("sourceItemId") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "repack_order" ADD CONSTRAINT "repack_order_sourcePackId_fkey" FOREIGN KEY ("sourcePackId") REFERENCES "item_pack"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "repack_order" ADD CONSTRAINT "repack_order_sourceUnitId_fkey" FOREIGN KEY ("sourceUnitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "repack_order" ADD CONSTRAINT "repack_order_sourceLotId_fkey" FOREIGN KEY ("sourceLotId") REFERENCES "stock_lot"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "repack_order_line" ADD CONSTRAINT "repack_order_line_repackOrderId_fkey" FOREIGN KEY ("repackOrderId") REFERENCES "repack_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "repack_order_line" ADD CONSTRAINT "repack_order_line_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "repack_order_line" ADD CONSTRAINT "repack_order_line_targetItemId_fkey" FOREIGN KEY ("targetItemId") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "repack_order_line" ADD CONSTRAINT "repack_order_line_targetPackId_fkey" FOREIGN KEY ("targetPackId") REFERENCES "item_pack"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "repack_order_line" ADD CONSTRAINT "repack_order_line_targetUnitId_fkey" FOREIGN KEY ("targetUnitId") REFERENCES "unit_of_measure"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "repack_order_line" ADD CONSTRAINT "repack_order_line_targetLotId_fkey" FOREIGN KEY ("targetLotId") REFERENCES "stock_lot"("id") ON DELETE SET NULL ON UPDATE CASCADE;

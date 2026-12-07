-- CreateEnum
CREATE TYPE "AddonSelectionMode" AS ENUM ('SINGLE', 'MULTIPLE');

-- CreateEnum
CREATE TYPE "AddonChargeScope" AS ENUM ('PER_UNIT', 'FLAT_PER_LINE');

-- AlterTable
ALTER TABLE "sales_order_line"
ADD COLUMN "addonsTotalCents" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "production_material_reservation"
ADD COLUMN "productionBatchAddonId" TEXT;

-- CreateTable
CREATE TABLE "addon_group" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "selectionMode" "AddonSelectionMode" NOT NULL DEFAULT 'MULTIPLE',
    "minSelections" INTEGER NOT NULL DEFAULT 0,
    "maxSelections" INTEGER,
    "isRequired" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "addon_group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "addon_option" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "addonGroupId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "priceDeltaCents" INTEGER NOT NULL DEFAULT 0,
    "chargeScope" "AddonChargeScope" NOT NULL DEFAULT 'PER_UNIT',
    "maxQuantity" INTEGER NOT NULL DEFAULT 1,
    "componentItemId" TEXT,
    "componentPackId" TEXT,
    "componentQuantity" INTEGER NOT NULL DEFAULT 1,
    "scrapBps" INTEGER NOT NULL DEFAULT 0,
    "operationSequence" INTEGER,
    "productionInstructions" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "addon_option_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_addon_group" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "addonGroupId" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isRequiredOverride" BOOLEAN,
    "selectionModeOverride" "AddonSelectionMode",
    "minSelectionsOverride" INTEGER,
    "maxSelectionsOverride" INTEGER,
    "includedFreeSelections" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_addon_group_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "item_addon_option_override" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "itemAddonGroupId" TEXT NOT NULL,
    "addonOptionId" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "isDefaultOverride" BOOLEAN,
    "priceDeltaCentsOverride" INTEGER,
    "chargeScopeOverride" "AddonChargeScope",
    "maxQuantityOverride" INTEGER,
    "componentQuantityOverride" INTEGER,
    "productionInstructionsOverride" TEXT,
    "sortOrderOverride" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "item_addon_option_override_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_line_addon" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "orderLineId" TEXT NOT NULL,
    "addonGroupId" TEXT,
    "addonOptionId" TEXT,
    "groupCode" TEXT NOT NULL,
    "groupName" TEXT NOT NULL,
    "optionCode" TEXT NOT NULL,
    "optionName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "chargeScope" "AddonChargeScope" NOT NULL DEFAULT 'PER_UNIT',
    "unitPriceDeltaCents" INTEGER NOT NULL DEFAULT 0,
    "totalPriceDeltaCents" INTEGER NOT NULL DEFAULT 0,
    "componentItemId" TEXT,
    "componentPackId" TEXT,
    "componentBaseQtyPerUnit" INTEGER NOT NULL DEFAULT 0,
    "scrapBps" INTEGER NOT NULL DEFAULT 0,
    "operationSequence" INTEGER,
    "productionInstructions" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_line_addon_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_batch_addon" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "productionBatchId" TEXT NOT NULL,
    "orderLineAddonId" TEXT,
    "addonGroupId" TEXT,
    "addonOptionId" TEXT,
    "groupCode" TEXT NOT NULL,
    "groupName" TEXT NOT NULL,
    "optionCode" TEXT NOT NULL,
    "optionName" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "componentItemId" TEXT,
    "componentPackId" TEXT,
    "totalRequiredBaseQty" INTEGER NOT NULL DEFAULT 0,
    "scrapAllowanceQty" INTEGER NOT NULL DEFAULT 0,
    "operationSequence" INTEGER,
    "productionInstructions" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "production_batch_addon_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pmr_org_batch_addon_idx" ON "production_material_reservation"("organizationId", "productionBatchAddonId");

-- CreateIndex
CREATE UNIQUE INDEX "addon_group_organizationId_code_key" ON "addon_group"("organizationId", "code");
CREATE INDEX "addon_group_organizationId_isActive_sortOrder_idx" ON "addon_group"("organizationId", "isActive", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "addon_option_organizationId_addonGroupId_code_key" ON "addon_option"("organizationId", "addonGroupId", "code");
CREATE INDEX "addon_option_organizationId_addonGroupId_sortOrder_idx" ON "addon_option"("organizationId", "addonGroupId", "sortOrder");
CREATE INDEX "addon_option_organizationId_componentItemId_idx" ON "addon_option"("organizationId", "componentItemId");

-- CreateIndex
CREATE UNIQUE INDEX "item_addon_group_organizationId_itemId_addonGroupId_key" ON "item_addon_group"("organizationId", "itemId", "addonGroupId");
CREATE INDEX "item_addon_group_organizationId_itemId_sortOrder_idx" ON "item_addon_group"("organizationId", "itemId", "sortOrder");
CREATE INDEX "item_addon_group_organizationId_addonGroupId_idx" ON "item_addon_group"("organizationId", "addonGroupId");

-- CreateIndex
CREATE UNIQUE INDEX "item_addon_option_override_organizationId_itemAddonGroupId_addonOptionId_key" ON "item_addon_option_override"("organizationId", "itemAddonGroupId", "addonOptionId");
CREATE INDEX "item_addon_option_override_organizationId_itemAddonGroupId_idx" ON "item_addon_option_override"("organizationId", "itemAddonGroupId");

-- CreateIndex
CREATE INDEX "order_line_addon_organizationId_orderLineId_idx" ON "order_line_addon"("organizationId", "orderLineId");
CREATE INDEX "order_line_addon_organizationId_addonOptionId_idx" ON "order_line_addon"("organizationId", "addonOptionId");

-- CreateIndex
CREATE INDEX "production_batch_addon_organizationId_productionBatchId_idx" ON "production_batch_addon"("organizationId", "productionBatchId");
CREATE INDEX "production_batch_addon_organizationId_componentItemId_idx" ON "production_batch_addon"("organizationId", "componentItemId");

-- AddForeignKey
ALTER TABLE "production_material_reservation" ADD CONSTRAINT "production_material_reservation_productionBatchAddonId_fkey" FOREIGN KEY ("productionBatchAddonId") REFERENCES "production_batch_addon"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "addon_group" ADD CONSTRAINT "addon_group_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "addon_option" ADD CONSTRAINT "addon_option_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "addon_option" ADD CONSTRAINT "addon_option_addonGroupId_fkey" FOREIGN KEY ("addonGroupId") REFERENCES "addon_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "addon_option" ADD CONSTRAINT "addon_option_componentItemId_fkey" FOREIGN KEY ("componentItemId") REFERENCES "item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "addon_option" ADD CONSTRAINT "addon_option_componentPackId_fkey" FOREIGN KEY ("componentPackId") REFERENCES "item_pack"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "item_addon_group" ADD CONSTRAINT "item_addon_group_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "item_addon_group" ADD CONSTRAINT "item_addon_group_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "item_addon_group" ADD CONSTRAINT "item_addon_group_addonGroupId_fkey" FOREIGN KEY ("addonGroupId") REFERENCES "addon_group"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "item_addon_option_override" ADD CONSTRAINT "item_addon_option_override_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "item_addon_option_override" ADD CONSTRAINT "item_addon_option_override_itemAddonGroupId_fkey" FOREIGN KEY ("itemAddonGroupId") REFERENCES "item_addon_group"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "item_addon_option_override" ADD CONSTRAINT "item_addon_option_override_addonOptionId_fkey" FOREIGN KEY ("addonOptionId") REFERENCES "addon_option"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "order_line_addon" ADD CONSTRAINT "order_line_addon_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_line_addon" ADD CONSTRAINT "order_line_addon_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "sales_order_line"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "order_line_addon" ADD CONSTRAINT "order_line_addon_addonOptionId_fkey" FOREIGN KEY ("addonOptionId") REFERENCES "addon_option"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "order_line_addon" ADD CONSTRAINT "order_line_addon_componentItemId_fkey" FOREIGN KEY ("componentItemId") REFERENCES "item"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "order_line_addon" ADD CONSTRAINT "order_line_addon_componentPackId_fkey" FOREIGN KEY ("componentPackId") REFERENCES "item_pack"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "production_batch_addon" ADD CONSTRAINT "production_batch_addon_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "production_batch_addon" ADD CONSTRAINT "production_batch_addon_productionBatchId_fkey" FOREIGN KEY ("productionBatchId") REFERENCES "production_batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "production_batch_addon" ADD CONSTRAINT "production_batch_addon_orderLineAddonId_fkey" FOREIGN KEY ("orderLineAddonId") REFERENCES "order_line_addon"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "production_batch_addon" ADD CONSTRAINT "production_batch_addon_addonOptionId_fkey" FOREIGN KEY ("addonOptionId") REFERENCES "addon_option"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "production_batch_addon" ADD CONSTRAINT "production_batch_addon_componentItemId_fkey" FOREIGN KEY ("componentItemId") REFERENCES "item"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "production_batch_addon" ADD CONSTRAINT "production_batch_addon_componentPackId_fkey" FOREIGN KEY ("componentPackId") REFERENCES "item_pack"("id") ON DELETE SET NULL ON UPDATE CASCADE;

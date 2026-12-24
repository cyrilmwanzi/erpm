-- Low-stock policy, alerts, replenishment drafts, stock balance threshold overrides,
-- item target stock qty, and EXPIRY / LOW_STOCK staff notification categories.

DO $$ BEGIN
  CREATE TYPE "StaffNotificationCategory" AS ENUM (
    'SHIFT',
    'TASK',
    'APPROVAL',
    'LEAVE',
    'HANDOVER',
    'EXPIRY',
    'LOW_STOCK',
    'SYSTEM'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "NotificationSeverity" AS ENUM ('INFO', 'SUCCESS', 'WARNING', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "PushDevicePlatform" AS ENUM ('ANDROID', 'IOS', 'WEB');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE "StaffNotificationCategory" ADD VALUE IF NOT EXISTS 'EXPIRY';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TYPE "StaffNotificationCategory" ADD VALUE IF NOT EXISTS 'LOW_STOCK';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "LowStockAlertSeverity" AS ENUM ('WARNING', 'CRITICAL');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "LowStockAlertStatus" AS ENUM ('OPEN', 'ACKNOWLEDGED', 'RESOLVED', 'DISMISSED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ThresholdSource" AS ENUM ('LOCATION', 'ITEM', 'ORG_DEFAULT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ReplenishmentDraftScope" AS ENUM ('LOCATION', 'ORGANIZATION');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "ReplenishmentDraftStatus" AS ENUM ('DRAFT', 'CONVERTED', 'ARCHIVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE "item"
  ADD COLUMN IF NOT EXISTS "targetStockQty" INTEGER;

ALTER TABLE "stock_balance"
  ADD COLUMN IF NOT EXISTS "reorderPointOverride" INTEGER,
  ADD COLUMN IF NOT EXISTS "targetStockQtyOverride" INTEGER,
  ADD COLUMN IF NOT EXISTS "lowStockAlertsEnabled" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "staff_notification" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "staffId" TEXT,
  "category" "StaffNotificationCategory" NOT NULL DEFAULT 'SYSTEM',
  "severity" "NotificationSeverity" NOT NULL DEFAULT 'INFO',
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "targetType" TEXT,
  "referenceId" TEXT,
  "metadata" JSONB,
  "readAt" TIMESTAMP(3),
  "dedupeKey" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "staff_notification_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "staff_notification_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "staff_notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "staff_notification_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "staff_notification_organizationId_userId_dedupeKey_key" ON "staff_notification"("organizationId", "userId", "dedupeKey");
CREATE INDEX IF NOT EXISTS "staff_notification_organizationId_userId_readAt_createdAt_idx" ON "staff_notification"("organizationId", "userId", "readAt", "createdAt");
CREATE INDEX IF NOT EXISTS "staff_notification_organizationId_userId_category_createdAt_idx" ON "staff_notification"("organizationId", "userId", "category", "createdAt");

CREATE TABLE IF NOT EXISTS "push_device_token" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "staffId" TEXT,
  "token" TEXT NOT NULL,
  "platform" "PushDevicePlatform" NOT NULL DEFAULT 'ANDROID',
  "deviceLabel" TEXT,
  "appVersion" TEXT,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "push_device_token_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "push_device_token_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "push_device_token_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "push_device_token_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "push_device_token_token_key" ON "push_device_token"("token");
CREATE INDEX IF NOT EXISTS "push_device_token_organizationId_userId_enabled_idx" ON "push_device_token"("organizationId", "userId", "enabled");
CREATE INDEX IF NOT EXISTS "push_device_token_userId_enabled_idx" ON "push_device_token"("userId", "enabled");

CREATE TABLE IF NOT EXISTS "notification_preference" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "shiftsEnabled" BOOLEAN NOT NULL DEFAULT true,
  "tasksEnabled" BOOLEAN NOT NULL DEFAULT true,
  "approvalsEnabled" BOOLEAN NOT NULL DEFAULT true,
  "leaveEnabled" BOOLEAN NOT NULL DEFAULT true,
  "handoversEnabled" BOOLEAN NOT NULL DEFAULT true,
  "expiryEnabled" BOOLEAN NOT NULL DEFAULT true,
  "lowStockEnabled" BOOLEAN NOT NULL DEFAULT true,
  "systemEnabled" BOOLEAN NOT NULL DEFAULT true,
  "pushEnabled" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notification_preference_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "notification_preference_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "notification_preference_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "notification_preference_organizationId_userId_key" ON "notification_preference"("organizationId", "userId");
CREATE INDEX IF NOT EXISTS "notification_preference_userId_idx" ON "notification_preference"("userId");

ALTER TABLE "notification_preference"
  ADD COLUMN IF NOT EXISTS "expiryEnabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "lowStockEnabled" BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "low_stock_policy" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "defaultReorderPoint" INTEGER NOT NULL DEFAULT 10,
  "defaultTargetStockQty" INTEGER,
  "scanIntervalMinutes" INTEGER NOT NULL DEFAULT 60,
  "isScannerActive" BOOLEAN NOT NULL DEFAULT true,
  "lastScannedAt" TIMESTAMP(3),
  "lastScanSummary" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "low_stock_policy_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "low_stock_policy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "low_stock_policy_organizationId_key" ON "low_stock_policy"("organizationId");

CREATE TABLE IF NOT EXISTS "low_stock_alert" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "locationId" TEXT NOT NULL,
  "severity" "LowStockAlertSeverity" NOT NULL,
  "status" "LowStockAlertStatus" NOT NULL DEFAULT 'OPEN',
  "dedupeKey" TEXT NOT NULL,
  "onHandQty" INTEGER NOT NULL,
  "reservedQty" INTEGER NOT NULL,
  "availableQty" INTEGER NOT NULL,
  "effectiveThreshold" INTEGER NOT NULL,
  "effectiveTargetQty" INTEGER,
  "thresholdSource" "ThresholdSource" NOT NULL,
  "suggestedOrderQty" INTEGER NOT NULL DEFAULT 1,
  "preferredSupplierId" TEXT,
  "acknowledgedAt" TIMESTAMP(3),
  "acknowledgedByUserId" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "resolvedByUserId" TEXT,
  "resolutionNotes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "low_stock_alert_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "low_stock_alert_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "low_stock_alert_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "item"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "low_stock_alert_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "low_stock_alert_organizationId_dedupeKey_key" ON "low_stock_alert"("organizationId", "dedupeKey");
CREATE INDEX IF NOT EXISTS "low_stock_alert_organizationId_status_severity_idx" ON "low_stock_alert"("organizationId", "status", "severity");
CREATE INDEX IF NOT EXISTS "low_stock_alert_organizationId_itemId_locationId_idx" ON "low_stock_alert"("organizationId", "itemId", "locationId");

CREATE TABLE IF NOT EXISTS "replenishment_draft" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "draftNumber" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "scope" "ReplenishmentDraftScope" NOT NULL DEFAULT 'ORGANIZATION',
  "locationId" TEXT,
  "status" "ReplenishmentDraftStatus" NOT NULL DEFAULT 'DRAFT',
  "notes" TEXT,
  "convertedAt" TIMESTAMP(3),
  "convertedByUserId" TEXT,
  "createdByUserId" TEXT,
  "updatedByUserId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "replenishment_draft_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "replenishment_draft_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "replenishment_draft_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "replenishment_draft_organizationId_draftNumber_key" ON "replenishment_draft"("organizationId", "draftNumber");
CREATE INDEX IF NOT EXISTS "replenishment_draft_organizationId_status_scope_idx" ON "replenishment_draft"("organizationId", "status", "scope");
CREATE INDEX IF NOT EXISTS "replenishment_draft_organizationId_locationId_idx" ON "replenishment_draft"("organizationId", "locationId");

CREATE TABLE IF NOT EXISTS "replenishment_draft_line" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "draftId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "locationId" TEXT NOT NULL,
  "supplierId" TEXT,
  "supplierItemId" TEXT,
  "currentAvailableQty" INTEGER NOT NULL DEFAULT 0,
  "effectiveThreshold" INTEGER NOT NULL DEFAULT 0,
  "orderQty" INTEGER NOT NULL,
  "unitCostCents" INTEGER NOT NULL DEFAULT 0,
  "currency" TEXT NOT NULL DEFAULT 'USD',
  "sourceAlertId" TEXT,
  "generatedPurchaseOrderId" TEXT,
  "notes" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "replenishment_draft_line_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "replenishment_draft_line_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "replenishment_draft_line_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "replenishment_draft"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "replenishment_draft_line_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "item"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "replenishment_draft_line_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "replenishment_draft_line_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "replenishment_draft_line_supplierItemId_fkey" FOREIGN KEY ("supplierItemId") REFERENCES "supplier_item"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "replenishment_draft_line_sourceAlertId_fkey" FOREIGN KEY ("sourceAlertId") REFERENCES "low_stock_alert"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "replenishment_draft_line_generatedPurchaseOrderId_fkey" FOREIGN KEY ("generatedPurchaseOrderId") REFERENCES "purchase_order"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "replenishment_draft_line_organizationId_draftId_itemId_locationId_key" ON "replenishment_draft_line"("organizationId", "draftId", "itemId", "locationId");
CREATE INDEX IF NOT EXISTS "replenishment_draft_line_organizationId_draftId_supplierId_idx" ON "replenishment_draft_line"("organizationId", "draftId", "supplierId");
CREATE INDEX IF NOT EXISTS "replenishment_draft_line_organizationId_generatedPurchaseOrderId_idx" ON "replenishment_draft_line"("organizationId", "generatedPurchaseOrderId");

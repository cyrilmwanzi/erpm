-- Add new enums, tables, columns, indexes, and foreign keys to match schema.prisma

-- CreateEnum
CREATE TYPE "CustomerPoStatus" AS ENUM ('RECEIVED', 'CONFIRMED', 'PARTIALLY_INVOICED', 'INVOICED', 'COMPLETED', 'CANCELLED', 'REJECTED');

CREATE TYPE "OrderType" AS ENUM ('STANDARD', 'CUSTOM', 'PREORDER');

CREATE TYPE "OrderPlanningStatus" AS ENUM ('UNPLANNED', 'PENDING_REVIEW', 'SCHEDULED', 'IN_PRODUCTION', 'READY', 'CANCELLED');

CREATE TYPE "CapacityReservationStatus" AS ENUM ('ACTIVE', 'CONSUMED', 'RELEASED');

CREATE TYPE "DeliveryMode" AS ENUM ('IN_HOUSE', 'THIRD_PARTY');

CREATE TYPE "CodStatus" AS ENUM ('NOT_APPLICABLE', 'PENDING', 'PARTIAL', 'COLLECTED', 'RECONCILED');

CREATE TYPE "VehicleType" AS ENUM ('MOTORCYCLE', 'VAN', 'TRUCK', 'CAR', 'BICYCLE', 'OTHER');

CREATE TYPE "VehicleStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'INACTIVE');

CREATE TYPE "DeliveryRunStatus" AS ENUM ('PLANNED', 'LOADING', 'DISPATCHED', 'IN_PROGRESS', 'AWAITING_SETTLEMENT', 'COMPLETED', 'CANCELLED');

CREATE TYPE "DeliveryStopStatus" AS ENUM ('PENDING', 'EN_ROUTE', 'ARRIVED', 'DELIVERED', 'FAILED', 'SKIPPED');

CREATE TYPE "CarrierProviderType" AS ENUM ('MANUAL', 'CUSTOM_WEBHOOK', 'DHL', 'FEDEX', 'UPS', 'GLOVO', 'SENDY', 'FARAS');

CREATE TYPE "ThirdPartyShipmentMode" AS ENUM ('MANUAL', 'API_DISPATCH');

CREATE TYPE "ThirdPartyShipmentStatus" AS ENUM ('CREATED', 'LABEL_READY', 'DISPATCHED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'ATTEMPT_FAILED', 'DELIVERED', 'RETURNED', 'CANCELLED');

CREATE TYPE "DeliveryAttemptOutcome" AS ENUM ('SUCCEEDED', 'FAILED');

CREATE TYPE "DeliveryFailureReason" AS ENUM ('NO_ANSWER', 'WRONG_ADDRESS', 'CUSTOMER_REFUSED', 'PAYMENT_UNAVAILABLE', 'ACCESS_ISSUE', 'DAMAGED_GOODS', 'WEATHER_DELAY', 'OTHER');

CREATE TYPE "DeliveryPodMethod" AS ENUM ('NONE', 'SIGNATURE', 'PHOTO', 'OTP', 'COMBINED');

CREATE TYPE "StaffShiftStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'OPEN', 'CLAIMED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'NO_SHOW');

CREATE TYPE "ShiftSwapRequestType" AS ENUM ('DIRECT_SWAP', 'OPEN_OFFER');

CREATE TYPE "ShiftSwapRequestStatus" AS ENUM ('PENDING_PEER', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED', 'CANCELLED');

CREATE TYPE "AttendanceLogStatus" AS ENUM ('CLOCKED_IN', 'ON_BREAK', 'CLOCKED_OUT', 'MISSED', 'MANUAL_ADJUSTMENT');

CREATE TYPE "WorkItemSourceType" AS ENUM ('GENERAL', 'PRODUCTION_OPERATION', 'STAFF_JOB', 'QUALITY_CHECK', 'MAINTENANCE', 'DELIVERY');

CREATE TYPE "WorkItemStatus" AS ENUM ('BACKLOG', 'TODO', 'IN_PROGRESS', 'BLOCKED', 'IN_REVIEW', 'DONE', 'CANCELLED');

CREATE TYPE "WorkItemPriority" AS ENUM ('LOW', 'NORMAL', 'HIGH', 'URGENT');

CREATE TYPE "WorkItemDependencyType" AS ENUM ('FINISH_TO_START');

CREATE TYPE "WorkItemOutcome" AS ENUM ('ON_TIME', 'LATE', 'REWORK', 'CANCELLED');

CREATE TYPE "ReviewCycleFrequency" AS ENUM ('WEEKLY', 'MONTHLY', 'QUARTERLY', 'ANNUAL', 'PROBATION', 'AD_HOC');

CREATE TYPE "ReviewCycleStatus" AS ENUM ('DRAFT', 'ACTIVE', 'CALIBRATING', 'CLOSED', 'ARCHIVED');

CREATE TYPE "PerformanceReviewStatus" AS ENUM ('DRAFT', 'SELF_REVIEW', 'MANAGER_REVIEW', 'CALIBRATED', 'SHARED', 'ACKNOWLEDGED');

CREATE TYPE "PerformanceRatingTier" AS ENUM ('EXCEEDS', 'MEETS_PLUS', 'MEETS', 'DEVELOPING', 'NEEDS_IMPROVEMENT');

CREATE TYPE "PerformanceGoalStatus" AS ENUM ('DRAFT', 'ACTIVE', 'ACHIEVED', 'MISSED', 'CANCELLED');

CREATE TYPE "GeofenceEnforcementMode" AS ENUM ('OFF', 'WARN', 'STRICT');

CREATE TYPE "UnclosedTimerBehavior" AS ENUM ('BLOCK', 'AUTO_STOP_AND_LOG');

CREATE TYPE "AttendanceApprovalStatus" AS ENUM ('AUTO_APPROVED', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED');

CREATE TYPE "ShiftVerificationMethod" AS ENUM ('SELF', 'KIOSK_PIN', 'KIOSK_BADGE', 'GEO', 'MANUAL', 'MCP');

CREATE TYPE "ShiftHandoverStatus" AS ENUM ('SUBMITTED', 'ACKNOWLEDGED', 'FLAGGED');

CREATE TYPE "TimesheetPeriodStatus" AS ENUM ('OPEN', 'SUBMITTED', 'APPROVED', 'LOCKED');

CREATE TYPE "WorkItemReviewDecision" AS ENUM ('APPROVED', 'REJECTED');

CREATE TYPE "DeviceCheckInStatus" AS ENUM ('ACTIVE', 'CHECKED_OUT', 'SWITCHED', 'EXPIRED', 'FORCE_REVOKED');

CREATE TYPE "DeviceCheckInMethod" AS ENUM ('PIN', 'BADGE', 'MANUAL');

CREATE TYPE "CustomerAccountStatus" AS ENUM ('ACTIVE', 'PENDING_VERIFICATION', 'SUSPENDED', 'LOCKED');

CREATE TYPE "CustomerOtpChannel" AS ENUM ('EMAIL', 'PHONE');

CREATE TYPE "CustomerOtpPurpose" AS ENUM ('REGISTER_VERIFY', 'SIGN_IN', 'PASSWORD_RESET', 'CONTACT_VERIFY');

CREATE TYPE "WorkflowAutomationType" AS ENUM ('EXPIRY_SCAN', 'SCHEDULED_REPORTS', 'COMMUNICATION_OUTBOX', 'ORDER_FULFILLMENT', 'PROCUREMENT_LIFECYCLE', 'PRODUCTION_BATCH', 'BILLING_LIFECYCLE', 'ORGANIZATION_ONBOARDING', 'STAFF_SHIFT_AUTOMATION', 'WORK_ITEM_SLA', 'APPROVAL_ESCALATION', 'CRM_SYNC');

CREATE TYPE "WorkflowExecutionStatus" AS ENUM ('RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'TERMINATED', 'TIMED_OUT', 'FALLBACK_EXECUTED');

CREATE TYPE "McpExecutionMode" AS ENUM ('READ_ONLY', 'DRAFT_ONLY', 'APPROVAL_REQUIRED', 'DIRECT_ALLOWED');

CREATE TYPE "McpPrincipalType" AS ENUM ('OAUTH_CLIENT', 'PAT');

CREATE TYPE "McpActionStatus" AS ENUM ('DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'EXECUTED', 'PUBLISHED', 'REJECTED', 'UNDONE', 'FAILED');

-- AlterTable
ALTER TABLE "sales_invoice" ALTER COLUMN "orderId" DROP NOT NULL;
ALTER TABLE "customer_payment" ALTER COLUMN "orderId" DROP NOT NULL;
ALTER TABLE "payment_receipt" ALTER COLUMN "orderId" DROP NOT NULL,
ALTER COLUMN "channel" SET DEFAULT 'B2B';

ALTER TABLE "location" ADD COLUMN IF NOT EXISTS "latitude" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "longitude" DOUBLE PRECISION,
ADD COLUMN IF NOT EXISTS "geofenceRadiusMeters" INTEGER;

ALTER TABLE "customer" ADD COLUMN IF NOT EXISTS "creditLimitCents" INTEGER,
ADD COLUMN IF NOT EXISTS "creditHold" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "sales_order" ADD COLUMN IF NOT EXISTS "orderType" "OrderType" NOT NULL DEFAULT 'STANDARD',
ADD COLUMN IF NOT EXISTS "planningStatus" "OrderPlanningStatus" NOT NULL DEFAULT 'UNPLANNED',
ADD COLUMN IF NOT EXISTS "customerPurchaseOrderId" TEXT,
ADD COLUMN IF NOT EXISTS "customerPoNumber" TEXT,
ADD COLUMN IF NOT EXISTS "depositRequiredCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "scheduledTargetAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "slotWindowStart" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "slotWindowEnd" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "autoPlanProduction" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "sales_order_line" ADD COLUMN IF NOT EXISTS "productionRequiredBaseQty" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "estimatedProductionMinutes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "isCustom" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "customizationSpecs" JSONB,
ADD COLUMN IF NOT EXISTS "customNotes" TEXT,
ADD COLUMN IF NOT EXISTS "customBomId" TEXT,
ADD COLUMN IF NOT EXISTS "customRoutingId" TEXT,
ADD COLUMN IF NOT EXISTS "requestedDueAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "requiredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "sales_invoice" ADD COLUMN IF NOT EXISTS "customerPurchaseOrderId" TEXT,
ADD COLUMN IF NOT EXISTS "customerPoNumber" TEXT,
ADD COLUMN IF NOT EXISTS "paymentTermsDays" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "fulfillment_settings" ADD COLUMN IF NOT EXISTS "defaultDeliveryMode" "DeliveryMode" NOT NULL DEFAULT 'IN_HOUSE',
ADD COLUMN IF NOT EXISTS "requirePodForInHouse" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "requirePodForThirdParty" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "defaultPodMethod" "DeliveryPodMethod" NOT NULL DEFAULT 'SIGNATURE',
ADD COLUMN IF NOT EXISTS "otpExpiryMinutes" INTEGER NOT NULL DEFAULT 120,
ADD COLUMN IF NOT EXISTS "maxDeliveryAttempts" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN IF NOT EXISTS "autoRescheduleFailedDeliveries" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "defaultRetryDelayMinutes" INTEGER NOT NULL DEFAULT 1440,
ADD COLUMN IF NOT EXISTS "publicTrackingRequirePhoneLast4" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "order_fulfillment" ADD COLUMN IF NOT EXISTS "deliveryMode" "DeliveryMode",
ADD COLUMN IF NOT EXISTS "trackingCode" TEXT,
ADD COLUMN IF NOT EXISTS "trackingTokenHash" TEXT,
ADD COLUMN IF NOT EXISTS "deliveryFeeCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "parcelCount" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN IF NOT EXISTS "totalWeightGrams" INTEGER,
ADD COLUMN IF NOT EXISTS "codExpectedCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "codCollectedCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "codStatus" "CodStatus" NOT NULL DEFAULT 'NOT_APPLICABLE',
ADD COLUMN IF NOT EXISTS "requiredPodMethod" "DeliveryPodMethod" NOT NULL DEFAULT 'NONE',
ADD COLUMN IF NOT EXISTS "podOtpHash" TEXT,
ADD COLUMN IF NOT EXISTS "podOtpExpiresAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "podOtpAttemptCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "podOtpVerifiedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "attemptCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN IF NOT EXISTS "maxAttempts" INTEGER NOT NULL DEFAULT 3,
ADD COLUMN IF NOT EXISTS "lastAttemptAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "nextRetryAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "returnedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "returnReason" TEXT;

ALTER TABLE "registered_device" ADD COLUMN IF NOT EXISTS "workCenterId" TEXT,
ADD COLUMN IF NOT EXISTS "deviceCode" TEXT,
ADD COLUMN IF NOT EXISTS "credentialPrefix" TEXT,
ADD COLUMN IF NOT EXISTS "credentialHash" TEXT,
ADD COLUMN IF NOT EXISTS "allowedScopes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN IF NOT EXISTS "requireUserCheckIn" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN IF NOT EXISTS "restrictToBranchStaff" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN IF NOT EXISTS "checkInTtlMinutes" INTEGER NOT NULL DEFAULT 720,
ADD COLUMN IF NOT EXISTS "idleTimeoutMinutes" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN IF NOT EXISTS "initializedAt" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "initializedByUserId" TEXT,
ADD COLUMN IF NOT EXISTS "createdByUserId" TEXT;

ALTER TABLE "production_batch" ADD COLUMN IF NOT EXISTS "orderId" TEXT,
ADD COLUMN IF NOT EXISTS "orderLineId" TEXT,
ADD COLUMN IF NOT EXISTS "orderFulfillmentId" TEXT;

-- CreateTable
CREATE TABLE "passkey" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "publicKey" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "credentialID" TEXT NOT NULL,
    "counter" INTEGER NOT NULL DEFAULT 0,
    "deviceType" TEXT NOT NULL,
    "backedUp" BOOLEAN NOT NULL DEFAULT false,
    "transports" TEXT,
    "createdAt" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
    "aaguid" TEXT,

    CONSTRAINT "passkey_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "customer_purchase_order" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "internalRef" TEXT NOT NULL,
    "poNumber" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "status" "CustomerPoStatus" NOT NULL DEFAULT 'RECEIVED',
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "paymentTermsDays" INTEGER NOT NULL DEFAULT 30,
    "subtotalCents" INTEGER NOT NULL DEFAULT 0,
    "discountTotalCents" INTEGER NOT NULL DEFAULT 0,
    "taxCents" INTEGER NOT NULL DEFAULT 0,
    "totalCents" INTEGER NOT NULL DEFAULT 0,
    "invoicedAmountCents" INTEGER NOT NULL DEFAULT 0,
    "issueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveDate" TIMESTAMP(3),
    "expiryDate" TIMESTAMP(3),
    "billingAddress" JSONB,
    "shippingAddress" JSONB,
    "notes" TEXT,
    "documentUrl" TEXT,
    "storageKey" TEXT,
    "metadata" JSONB,
    "confirmedAt" TIMESTAMP(3),
    "confirmedByUserId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledByUserId" TEXT,
    "cancelReason" TEXT,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_purchase_order_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "customer_purchase_order_line" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerPurchaseOrderId" TEXT NOT NULL,
    "itemId" TEXT,
    "sku" TEXT,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "unitOfMeasure" TEXT NOT NULL DEFAULT 'unit',
    "quantity" INTEGER NOT NULL,
    "invoicedQuantity" INTEGER NOT NULL DEFAULT 0,
    "unitPriceCents" INTEGER NOT NULL,
    "discountCents" INTEGER NOT NULL DEFAULT 0,
    "lineTotalCents" INTEGER NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_purchase_order_line_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_vehicle" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "vehicleType" "VehicleType" NOT NULL DEFAULT 'VAN',
    "plateNumber" TEXT,
    "maxWeightGrams" INTEGER,
    "maxParcels" INTEGER,
    "homeLocationId" TEXT,
    "status" "VehicleStatus" NOT NULL DEFAULT 'ACTIVE',
    "notes" TEXT,
    "metadata" JSONB,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "archivedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_vehicle_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_run" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "runNumber" TEXT NOT NULL,
    "locationId" TEXT NOT NULL,
    "driverStaffId" TEXT,
    "driverName" TEXT,
    "driverPhone" TEXT,
    "vehicleId" TEXT,
    "status" "DeliveryRunStatus" NOT NULL DEFAULT 'PLANNED',
    "plannedDepartureAt" TIMESTAMP(3),
    "dispatchedAt" TIMESTAMP(3),
    "dispatchedByUserId" TEXT,
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "codExpectedTotalCents" INTEGER NOT NULL DEFAULT 0,
    "codCollectedTotalCents" INTEGER NOT NULL DEFAULT 0,
    "codReconciledCents" INTEGER NOT NULL DEFAULT 0,
    "codReconciledAt" TIMESTAMP(3),
    "codReconciledByUserId" TEXT,
    "codReconciliationNotes" TEXT,
    "notes" TEXT,
    "metadata" JSONB,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_run_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_run_stop" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "runId" TEXT NOT NULL,
    "fulfillmentId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "status" "DeliveryStopStatus" NOT NULL DEFAULT 'PENDING',
    "etaAt" TIMESTAMP(3),
    "arrivedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "codExpectedCents" INTEGER NOT NULL DEFAULT 0,
    "codCollectedCents" INTEGER NOT NULL DEFAULT 0,
    "codPaymentMethod" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_run_stop_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_carrier" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "providerType" "CarrierProviderType" NOT NULL DEFAULT 'MANUAL',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "outboundDispatchUrl" TEXT,
    "trackingUrlTemplate" TEXT,
    "defaultServiceLevel" TEXT,
    "apiCredentialsEncrypted" TEXT,
    "apiCredentialHint" TEXT,
    "webhookToken" TEXT NOT NULL,
    "webhookSecretEncrypted" TEXT,
    "webhookSecretHint" TEXT,
    "metadata" JSONB,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_carrier_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "third_party_shipment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "shipmentNumber" TEXT NOT NULL,
    "fulfillmentId" TEXT NOT NULL,
    "carrierId" TEXT,
    "carrierNameSnapshot" TEXT NOT NULL,
    "mode" "ThirdPartyShipmentMode" NOT NULL DEFAULT 'MANUAL',
    "status" "ThirdPartyShipmentStatus" NOT NULL DEFAULT 'CREATED',
    "serviceLevel" TEXT,
    "externalShipmentId" TEXT,
    "trackingNumber" TEXT,
    "waybillNumber" TEXT,
    "trackingUrl" TEXT,
    "labelStoredObjectId" TEXT,
    "shippingCostCents" INTEGER NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "rawEvents" JSONB,
    "lastWebhookAt" TIMESTAMP(3),
    "dispatchedAt" TIMESTAMP(3),
    "deliveredAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "third_party_shipment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_webhook_event" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "carrierId" TEXT NOT NULL,
    "shipmentId" TEXT,
    "externalEventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "signatureValid" BOOLEAN NOT NULL DEFAULT false,
    "payload" JSONB NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_webhook_event_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_attempt" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fulfillmentId" TEXT NOT NULL,
    "runStopId" TEXT,
    "shipmentId" TEXT,
    "attemptNumber" INTEGER NOT NULL,
    "outcome" "DeliveryAttemptOutcome" NOT NULL,
    "failureReason" "DeliveryFailureReason",
    "notes" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "photoAttachmentId" TEXT,
    "attemptedByUserId" TEXT,
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextRetryAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_attempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "delivery_proof" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "fulfillmentId" TEXT NOT NULL,
    "runStopId" TEXT,
    "shipmentId" TEXT,
    "method" "DeliveryPodMethod" NOT NULL,
    "recipientName" TEXT,
    "recipientRelation" TEXT,
    "otpVerified" BOOLEAN NOT NULL DEFAULT false,
    "signatureAttachmentId" TEXT,
    "photoAttachmentId" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "notes" TEXT,
    "capturedByUserId" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "delivery_proof_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shift_template" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "startTime" TEXT NOT NULL,
    "endTime" TEXT NOT NULL,
    "breakMinutes" INTEGER NOT NULL DEFAULT 0,
    "crossesMidnight" BOOLEAN NOT NULL DEFAULT false,
    "colorHex" TEXT,
    "locationId" TEXT,
    "departmentId" TEXT,
    "teamId" TEXT,
    "workCenterId" TEXT,
    "requiredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shift_template_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "staff_shift" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "shiftNumber" TEXT NOT NULL,
    "shiftTemplateId" TEXT,
    "staffId" TEXT,
    "locationId" TEXT,
    "departmentId" TEXT,
    "teamId" TEXT,
    "workCenterId" TEXT,
    "title" TEXT,
    "shiftDate" TIMESTAMP(3) NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "plannedBreakMinutes" INTEGER NOT NULL DEFAULT 0,
    "plannedWorkMinutes" INTEGER NOT NULL DEFAULT 0,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "status" "StaffShiftStatus" NOT NULL DEFAULT 'DRAFT',
    "requiredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT,
    "publishedAt" TIMESTAMP(3),
    "publishedByUserId" TEXT,
    "claimedAt" TIMESTAMP(3),
    "claimedByStaffId" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_shift_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shift_swap_request" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "requestType" "ShiftSwapRequestType" NOT NULL DEFAULT 'OPEN_OFFER',
    "requesterStaffId" TEXT NOT NULL,
    "targetStaffId" TEXT,
    "targetShiftId" TEXT,
    "status" "ShiftSwapRequestStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "reason" TEXT,
    "peerRespondedAt" TIMESTAMP(3),
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shift_swap_request_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "staff_attendance_log" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "shiftId" TEXT,
    "locationId" TEXT,
    "workCenterId" TEXT,
    "status" "AttendanceLogStatus" NOT NULL DEFAULT 'CLOCKED_IN',
    "verificationMethod" "ShiftVerificationMethod" NOT NULL DEFAULT 'SELF',
    "registeredDeviceId" TEXT,
    "deviceCheckInSessionId" TEXT,
    "checkInLatitude" DOUBLE PRECISION,
    "checkInLongitude" DOUBLE PRECISION,
    "checkInDistanceMeters" DOUBLE PRECISION,
    "checkOutLatitude" DOUBLE PRECISION,
    "checkOutLongitude" DOUBLE PRECISION,
    "checkOutDistanceMeters" DOUBLE PRECISION,
    "geofenceStatus" TEXT,
    "clockInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "clockOutAt" TIMESTAMP(3),
    "breakStartedAt" TIMESTAMP(3),
    "totalBreakMinutes" INTEGER NOT NULL DEFAULT 0,
    "workedMinutes" INTEGER NOT NULL DEFAULT 0,
    "lateMinutes" INTEGER NOT NULL DEFAULT 0,
    "earlyLeaveMinutes" INTEGER NOT NULL DEFAULT 0,
    "overtimeMinutes" INTEGER NOT NULL DEFAULT 0,
    "adherencePct" DOUBLE PRECISION,
    "notes" TEXT,
    "approvalStatus" "AttendanceApprovalStatus" NOT NULL DEFAULT 'AUTO_APPROVED',
    "approvedOvertimeMinutes" INTEGER,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "timesheetPeriodId" TEXT,
    "adjustedByUserId" TEXT,
    "adjustmentReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_attendance_log_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "work_item" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "itemNumber" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "sourceType" "WorkItemSourceType" NOT NULL DEFAULT 'GENERAL',
    "status" "WorkItemStatus" NOT NULL DEFAULT 'TODO',
    "priority" "WorkItemPriority" NOT NULL DEFAULT 'NORMAL',
    "locationId" TEXT,
    "departmentId" TEXT,
    "teamId" TEXT,
    "assignedStaffId" TEXT,
    "assignedByUserId" TEXT,
    "createdByStaffId" TEXT,
    "createdByUserId" TEXT,
    "staffShiftId" TEXT,
    "workCenterId" TEXT,
    "productionBatchId" TEXT,
    "productionOperationId" TEXT,
    "staffJobId" TEXT,
    "fulfillmentId" TEXT,
    "orderId" TEXT,
    "parentWorkItemId" TEXT,
    "requiredSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "checklist" JSONB,
    "estimatedMinutes" INTEGER NOT NULL DEFAULT 0,
    "actualMinutes" INTEGER NOT NULL DEFAULT 0,
    "scheduledStartAt" TIMESTAMP(3),
    "scheduledEndAt" TIMESTAMP(3),
    "dueAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),
    "slaBreached" BOOLEAN NOT NULL DEFAULT false,
    "completionOutcome" "WorkItemOutcome",
    "blockedReason" TEXT,
    "completionNotes" TEXT,
    "submittedForReviewAt" TIMESTAMP(3),
    "submittedByStaffId" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewDecision" "WorkItemReviewDecision",
    "reviewNote" TEXT,
    "reworkCount" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_item_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shift_attendance_policy" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "earlyCheckInWindowMinutes" INTEGER NOT NULL DEFAULT 30,
    "lateCheckInCutoffMinutes" INTEGER NOT NULL DEFAULT 120,
    "requireScheduledShiftForClockIn" BOOLEAN NOT NULL DEFAULT false,
    "requireLocationMatch" BOOLEAN NOT NULL DEFAULT true,
    "geofenceEnforcementMode" "GeofenceEnforcementMode" NOT NULL DEFAULT 'OFF',
    "defaultGeofenceRadiusMeters" INTEGER NOT NULL DEFAULT 150,
    "requireRegisteredDeviceCheckIn" BOOLEAN NOT NULL DEFAULT false,
    "requireActiveClockInForWorkItems" BOOLEAN NOT NULL DEFAULT false,
    "requireChecklistCompletionForReview" BOOLEAN NOT NULL DEFAULT true,
    "requireManagerApprovalForWorkItems" BOOLEAN NOT NULL DEFAULT false,
    "unclosedTimerBehavior" "UnclosedTimerBehavior" NOT NULL DEFAULT 'BLOCK',
    "requireHandoverOnIncompleteShift" BOOLEAN NOT NULL DEFAULT true,
    "lateApprovalThresholdMinutes" INTEGER NOT NULL DEFAULT 15,
    "overtimeApprovalThresholdMinutes" INTEGER NOT NULL DEFAULT 0,
    "requireManagerApprovalForExceptions" BOOLEAN NOT NULL DEFAULT true,
    "approvalEscalationMinutes" INTEGER NOT NULL DEFAULT 240,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shift_attendance_policy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "shift_handover" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "shiftId" TEXT NOT NULL,
    "submittedByStaffId" TEXT NOT NULL,
    "targetNextShiftId" TEXT,
    "locationId" TEXT,
    "status" "ShiftHandoverStatus" NOT NULL DEFAULT 'SUBMITTED',
    "handoverChecklist" JSONB,
    "carryOverWorkItemIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "incompleteWorkItemCount" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "acknowledgedByUserId" TEXT,
    "acknowledgedByStaffId" TEXT,
    "acknowledgedAt" TIMESTAMP(3),
    "acknowledgmentNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shift_handover_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "timesheet_period" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fromDate" TIMESTAMP(3) NOT NULL,
    "toDate" TIMESTAMP(3) NOT NULL,
    "locationId" TEXT,
    "departmentId" TEXT,
    "status" "TimesheetPeriodStatus" NOT NULL DEFAULT 'OPEN',
    "totalLogsCount" INTEGER NOT NULL DEFAULT 0,
    "totalWorkedMinutes" INTEGER NOT NULL DEFAULT 0,
    "totalOvertimeMinutes" INTEGER NOT NULL DEFAULT 0,
    "submittedByUserId" TEXT,
    "submittedAt" TIMESTAMP(3),
    "approvedByUserId" TEXT,
    "approvedAt" TIMESTAMP(3),
    "approvalNote" TEXT,
    "lockedByUserId" TEXT,
    "lockedAt" TIMESTAMP(3),
    "unlockedByUserId" TEXT,
    "unlockedAt" TIMESTAMP(3),
    "unlockReason" TEXT,
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "timesheet_period_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "work_item_dependency" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "workItemId" TEXT NOT NULL,
    "dependsOnWorkItemId" TEXT NOT NULL,
    "dependencyType" "WorkItemDependencyType" NOT NULL DEFAULT 'FINISH_TO_START',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "work_item_dependency_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "work_item_time_entry" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "workItemId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "userId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endedAt" TIMESTAMP(3),
    "durationMinutes" INTEGER NOT NULL DEFAULT 0,
    "isRunning" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "productionTimeLogId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_item_time_entry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "work_item_comment" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "workItemId" TEXT NOT NULL,
    "authorUserId" TEXT,
    "authorStaffId" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "work_item_comment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "performance_scoring_config" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "attendanceWeightPct" INTEGER NOT NULL DEFAULT 25,
    "workItemWeightPct" INTEGER NOT NULL DEFAULT 30,
    "productionWeightPct" INTEGER NOT NULL DEFAULT 30,
    "goalWeightPct" INTEGER NOT NULL DEFAULT 15,
    "lateGraceMinutes" INTEGER NOT NULL DEFAULT 10,
    "exceedsMinScore" INTEGER NOT NULL DEFAULT 90,
    "meetsPlusMinScore" INTEGER NOT NULL DEFAULT 80,
    "meetsMinScore" INTEGER NOT NULL DEFAULT 65,
    "developingMinScore" INTEGER NOT NULL DEFAULT 50,
    "defaultCompetencies" JSONB,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_scoring_config_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "performance_review_cycle" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "frequency" "ReviewCycleFrequency" NOT NULL DEFAULT 'QUARTERLY',
    "status" "ReviewCycleStatus" NOT NULL DEFAULT 'DRAFT',
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "selfReviewDueAt" TIMESTAMP(3),
    "managerReviewDueAt" TIMESTAMP(3),
    "departmentId" TEXT,
    "competencyRubric" JSONB,
    "weightsSnapshot" JSONB,
    "createdByUserId" TEXT,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_cycle_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "performance_review" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "reviewNumber" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "reviewerStaffId" TEXT,
    "status" "PerformanceReviewStatus" NOT NULL DEFAULT 'DRAFT',
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "metricsSnapshot" JSONB NOT NULL,
    "attendanceScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "workItemScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "productionScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "goalScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "systemScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "selfRatingScore" DOUBLE PRECISION,
    "selfCompetencyRatings" JSONB,
    "selfSummary" TEXT,
    "selfSubmittedAt" TIMESTAMP(3),
    "managerRatingScore" DOUBLE PRECISION,
    "managerCompetencyRatings" JSONB,
    "managerSummary" TEXT,
    "strengths" TEXT,
    "improvements" TEXT,
    "actionPlan" TEXT,
    "managerSubmittedAt" TIMESTAMP(3),
    "calibratedByUserId" TEXT,
    "calibratedAt" TIMESTAMP(3),
    "calibrationNotes" TEXT,
    "finalScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "ratingTier" "PerformanceRatingTier" NOT NULL DEFAULT 'MEETS',
    "sharedAt" TIMESTAMP(3),
    "acknowledgedAt" TIMESTAMP(3),
    "staffAcknowledgementNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_review_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "performance_goal" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "cycleId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "metricName" TEXT,
    "targetValue" DOUBLE PRECISION NOT NULL,
    "currentValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unit" TEXT,
    "weightPct" INTEGER NOT NULL DEFAULT 100,
    "progressPct" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" "PerformanceGoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "dueAt" TIMESTAMP(3),
    "achievedAt" TIMESTAMP(3),
    "createdByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "performance_goal_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "device_setup_token" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "setupCodePrefix" TEXT NOT NULL,
    "setupCodeHash" TEXT NOT NULL,
    "setupTokenHash" TEXT NOT NULL,
    "createdByUserId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "consumedByIdentifier" TEXT,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "device_setup_token_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "staff_device_credential" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "pinHash" TEXT,
    "badgeCodeHash" TEXT,
    "badgeCodeLast4" TEXT,
    "failedAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_device_credential_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "device_check_in_session" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "deviceId" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "locationId" TEXT,
    "checkInMethod" "DeviceCheckInMethod" NOT NULL DEFAULT 'PIN',
    "sessionTokenPrefix" TEXT NOT NULL,
    "sessionTokenHash" TEXT NOT NULL,
    "status" "DeviceCheckInStatus" NOT NULL DEFAULT 'ACTIVE',
    "checkedInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastActivityAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "checkedOutAt" TIMESTAMP(3),
    "checkedOutByUserId" TEXT,
    "checkOutReason" TEXT,
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "device_check_in_session_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "customer_account" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    "phoneVerified" BOOLEAN NOT NULL DEFAULT false,
    "passwordHash" TEXT,
    "status" "CustomerAccountStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "failedLoginAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "tokenVersion" INTEGER NOT NULL DEFAULT 1,
    "lastLoginAt" TIMESTAMP(3),
    "lastLoginIp" TEXT,
    "invitedByUserId" TEXT,
    "suspendedAt" TIMESTAMP(3),
    "suspendedByUserId" TEXT,
    "suspendedReason" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_account_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "customer_session" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerAccountId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "tokenFamilyId" TEXT NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "revokedReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_session_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "customer_otp_challenge" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "customerAccountId" TEXT,
    "channel" "CustomerOtpChannel" NOT NULL,
    "identifier" TEXT NOT NULL,
    "purpose" "CustomerOtpPurpose" NOT NULL,
    "codeHash" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "consumedAt" TIMESTAMP(3),
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_otp_challenge_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "organization_workflow_policy" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "workflowType" "WorkflowAutomationType" NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "scheduleEnabled" BOOLEAN NOT NULL DEFAULT false,
    "temporalScheduleId" TEXT,
    "cronExpression" TEXT,
    "intervalMinutes" INTEGER,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "config" JSONB,
    "lastTriggeredAt" TIMESTAMP(3),
    "lastCompletedAt" TIMESTAMP(3),
    "lastStatus" "WorkflowExecutionStatus",
    "lastError" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_workflow_policy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "organization_workflow_run" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "runId" TEXT,
    "workflowType" "WorkflowAutomationType" NOT NULL,
    "taskQueue" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "triggerSource" TEXT NOT NULL DEFAULT 'PROGRAMMATIC',
    "triggeredByUserId" TEXT,
    "status" "WorkflowExecutionStatus" NOT NULL DEFAULT 'RUNNING',
    "input" JSONB,
    "result" JSONB,
    "errorMessage" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_workflow_run_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "capacity_policy" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "locationId" TEXT,
    "workCenterId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "orderType" "OrderType",
    "slotIntervalMinutes" INTEGER NOT NULL DEFAULT 60,
    "maxOrdersPerSlot" INTEGER NOT NULL DEFAULT 10,
    "maxUnitsPerSlot" INTEGER NOT NULL DEFAULT 50,
    "maxProductionMinutesPerSlot" INTEGER NOT NULL DEFAULT 240,
    "dailyProductionCapMinutes" INTEGER,
    "minLeadTimeMinutes" INTEGER NOT NULL DEFAULT 120,
    "cutoffLeadMinutes" INTEGER NOT NULL DEFAULT 60,
    "maxStaffUtilizationPct" INTEGER NOT NULL DEFAULT 90,
    "operatingHours" JSONB,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "capacity_policy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "order_capacity_reservation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "capacityPolicyId" TEXT,
    "orderId" TEXT NOT NULL,
    "orderFulfillmentId" TEXT,
    "locationId" TEXT NOT NULL,
    "workCenterId" TEXT,
    "slotStart" TIMESTAMP(3) NOT NULL,
    "slotEnd" TIMESTAMP(3) NOT NULL,
    "reservedOrders" INTEGER NOT NULL DEFAULT 1,
    "reservedUnits" INTEGER NOT NULL DEFAULT 0,
    "reservedMinutes" INTEGER NOT NULL DEFAULT 0,
    "status" "CapacityReservationStatus" NOT NULL DEFAULT 'ACTIVE',
    "overriddenByUserId" TEXT,
    "overrideReason" TEXT,
    "createdByUserId" TEXT,
    "releasedAt" TIMESTAMP(3),
    "consumedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_capacity_reservation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "mcp_security_policy" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "mcpEnabled" BOOLEAN NOT NULL DEFAULT true,
    "defaultExecutionMode" "McpExecutionMode" NOT NULL DEFAULT 'APPROVAL_REQUIRED',
    "requireHumanApprovalForPublish" BOOLEAN NOT NULL DEFAULT true,
    "requireHumanApprovalForUndo" BOOLEAN NOT NULL DEFAULT false,
    "allowServicePrincipalDirectExecute" BOOLEAN NOT NULL DEFAULT false,
    "allowDraftStagedActions" BOOLEAN NOT NULL DEFAULT true,
    "deniedTools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "highRiskTools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxBatchSize" INTEGER NOT NULL DEFAULT 50,
    "draftTtlHours" INTEGER NOT NULL DEFAULT 72,
    "logReadTools" BOOLEAN NOT NULL DEFAULT true,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mcp_security_policy_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "mcp_client_rule" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "principalType" "McpPrincipalType" NOT NULL,
    "oauthClientId" TEXT,
    "patId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "executionMode" "McpExecutionMode" NOT NULL DEFAULT 'DRAFT_ONLY',
    "draftOnly" BOOLEAN NOT NULL DEFAULT false,
    "allowedTools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "deniedTools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "requireApprovalForTools" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxBatchSize" INTEGER,
    "notes" TEXT,
    "createdByUserId" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mcp_client_rule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "mcp_action_record" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "actionNumber" TEXT NOT NULL,
    "toolName" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "isMutation" BOOLEAN NOT NULL DEFAULT false,
    "status" "McpActionStatus" NOT NULL,
    "executionMode" "McpExecutionMode" NOT NULL,
    "authMethod" TEXT NOT NULL,
    "actorUserId" TEXT,
    "oauthClientId" TEXT,
    "clientId" TEXT,
    "patId" TEXT,
    "isServicePrincipal" BOOLEAN NOT NULL DEFAULT false,
    "inputArgs" JSONB,
    "previewSummary" JSONB,
    "resultSummary" JSONB,
    "targetEntityType" TEXT,
    "targetEntityId" TEXT,
    "targetEntityIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "beforeSnapshot" JSONB,
    "afterSnapshot" JSONB,
    "rollbackStrategy" TEXT,
    "errorMessage" TEXT,
    "parentActionId" TEXT,
    "undoneByActionId" TEXT,
    "reviewedByUserId" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" TEXT,
    "publishedByUserId" TEXT,
    "publishedAt" TIMESTAMP(3),
    "undoneByUserId" TEXT,
    "undoneAt" TIMESTAMP(3),
    "undoReason" TEXT,
    "expiresAt" TIMESTAMP(3),
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "mcp_action_record_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "passkey_credentialID_key" ON "passkey"("credentialID");

CREATE INDEX "passkey_userId_idx" ON "passkey"("userId");

CREATE INDEX "stock_movement_organizationId_stockLotId_idx" ON "stock_movement"("organizationId", "stockLotId");

CREATE INDEX "customer_purchase_order_organizationId_customerId_idx" ON "customer_purchase_order"("organizationId", "customerId");

CREATE INDEX "customer_purchase_order_organizationId_poNumber_idx" ON "customer_purchase_order"("organizationId", "poNumber");

CREATE INDEX "customer_purchase_order_organizationId_status_idx" ON "customer_purchase_order"("organizationId", "status");

CREATE INDEX "customer_purchase_order_organizationId_createdAt_idx" ON "customer_purchase_order"("organizationId", "createdAt");

CREATE UNIQUE INDEX "customer_purchase_order_organizationId_internalRef_key" ON "customer_purchase_order"("organizationId", "internalRef");

CREATE INDEX "customer_purchase_order_line_organizationId_customerPurchas_idx" ON "customer_purchase_order_line"("organizationId", "customerPurchaseOrderId");

CREATE INDEX "customer_purchase_order_line_organizationId_itemId_idx" ON "customer_purchase_order_line"("organizationId", "itemId");

CREATE INDEX "sales_order_organizationId_orderType_planningStatus_idx" ON "sales_order"("organizationId", "orderType", "planningStatus");

CREATE INDEX "sales_order_organizationId_customerPurchaseOrderId_idx" ON "sales_order"("organizationId", "customerPurchaseOrderId");

CREATE INDEX "sales_invoice_organizationId_customerPurchaseOrderId_idx" ON "sales_invoice"("organizationId", "customerPurchaseOrderId");

CREATE UNIQUE INDEX "order_fulfillment_trackingCode_key" ON "order_fulfillment"("trackingCode");

CREATE INDEX "order_fulfillment_organizationId_deliveryMode_deliveryStage_idx" ON "order_fulfillment"("organizationId", "deliveryMode", "deliveryStage");

CREATE INDEX "delivery_vehicle_organizationId_status_idx" ON "delivery_vehicle"("organizationId", "status");

CREATE INDEX "delivery_vehicle_organizationId_homeLocationId_idx" ON "delivery_vehicle"("organizationId", "homeLocationId");

CREATE UNIQUE INDEX "delivery_vehicle_organizationId_code_key" ON "delivery_vehicle"("organizationId", "code");

CREATE INDEX "delivery_run_organizationId_status_plannedDepartureAt_idx" ON "delivery_run"("organizationId", "status", "plannedDepartureAt");

CREATE INDEX "delivery_run_organizationId_driverStaffId_status_idx" ON "delivery_run"("organizationId", "driverStaffId", "status");

CREATE INDEX "delivery_run_organizationId_vehicleId_idx" ON "delivery_run"("organizationId", "vehicleId");

CREATE UNIQUE INDEX "delivery_run_organizationId_runNumber_key" ON "delivery_run"("organizationId", "runNumber");

CREATE INDEX "delivery_run_stop_organizationId_runId_status_idx" ON "delivery_run_stop"("organizationId", "runId", "status");

CREATE INDEX "delivery_run_stop_organizationId_fulfillmentId_idx" ON "delivery_run_stop"("organizationId", "fulfillmentId");

CREATE UNIQUE INDEX "delivery_run_stop_runId_sequence_key" ON "delivery_run_stop"("runId", "sequence");

CREATE UNIQUE INDEX "delivery_run_stop_runId_fulfillmentId_key" ON "delivery_run_stop"("runId", "fulfillmentId");

CREATE UNIQUE INDEX "delivery_carrier_webhookToken_key" ON "delivery_carrier"("webhookToken");

CREATE INDEX "delivery_carrier_organizationId_isActive_providerType_idx" ON "delivery_carrier"("organizationId", "isActive", "providerType");

CREATE UNIQUE INDEX "delivery_carrier_organizationId_code_key" ON "delivery_carrier"("organizationId", "code");

CREATE INDEX "third_party_shipment_organizationId_fulfillmentId_idx" ON "third_party_shipment"("organizationId", "fulfillmentId");

CREATE INDEX "third_party_shipment_organizationId_trackingNumber_idx" ON "third_party_shipment"("organizationId", "trackingNumber");

CREATE INDEX "third_party_shipment_organizationId_carrierId_status_idx" ON "third_party_shipment"("organizationId", "carrierId", "status");

CREATE UNIQUE INDEX "third_party_shipment_organizationId_shipmentNumber_key" ON "third_party_shipment"("organizationId", "shipmentNumber");

CREATE INDEX "delivery_webhook_event_organizationId_carrierId_processedAt_idx" ON "delivery_webhook_event"("organizationId", "carrierId", "processedAt");

CREATE INDEX "delivery_webhook_event_organizationId_shipmentId_idx" ON "delivery_webhook_event"("organizationId", "shipmentId");

CREATE UNIQUE INDEX "delivery_webhook_event_carrierId_externalEventId_key" ON "delivery_webhook_event"("carrierId", "externalEventId");

CREATE INDEX "delivery_attempt_organizationId_fulfillmentId_attemptedAt_idx" ON "delivery_attempt"("organizationId", "fulfillmentId", "attemptedAt");

CREATE INDEX "delivery_attempt_organizationId_outcome_idx" ON "delivery_attempt"("organizationId", "outcome");

CREATE UNIQUE INDEX "delivery_attempt_fulfillmentId_attemptNumber_key" ON "delivery_attempt"("fulfillmentId", "attemptNumber");

CREATE INDEX "delivery_proof_organizationId_fulfillmentId_capturedAt_idx" ON "delivery_proof"("organizationId", "fulfillmentId", "capturedAt");

CREATE UNIQUE INDEX "registered_device_credentialPrefix_key" ON "registered_device"("credentialPrefix");

CREATE UNIQUE INDEX "registered_device_credentialHash_key" ON "registered_device"("credentialHash");

CREATE INDEX "registered_device_organizationId_locationId_status_idx" ON "registered_device"("organizationId", "locationId", "status");

CREATE UNIQUE INDEX "registered_device_organizationId_deviceCode_key" ON "registered_device"("organizationId", "deviceCode");

CREATE INDEX "production_batch_organizationId_orderId_idx" ON "production_batch"("organizationId", "orderId");

CREATE INDEX "production_batch_organizationId_orderLineId_idx" ON "production_batch"("organizationId", "orderLineId");

CREATE INDEX "shift_template_organizationId_isActive_idx" ON "shift_template"("organizationId", "isActive");

CREATE UNIQUE INDEX "shift_template_organizationId_code_key" ON "shift_template"("organizationId", "code");

CREATE INDEX "staff_shift_organizationId_staffId_shiftDate_idx" ON "staff_shift"("organizationId", "staffId", "shiftDate");

CREATE INDEX "staff_shift_organizationId_status_startAt_idx" ON "staff_shift"("organizationId", "status", "startAt");

CREATE INDEX "staff_shift_organizationId_workCenterId_startAt_idx" ON "staff_shift"("organizationId", "workCenterId", "startAt");

CREATE INDEX "staff_shift_organizationId_locationId_shiftDate_idx" ON "staff_shift"("organizationId", "locationId", "shiftDate");

CREATE UNIQUE INDEX "staff_shift_organizationId_shiftNumber_key" ON "staff_shift"("organizationId", "shiftNumber");

CREATE INDEX "shift_swap_request_organizationId_shiftId_status_idx" ON "shift_swap_request"("organizationId", "shiftId", "status");

CREATE INDEX "shift_swap_request_organizationId_requesterStaffId_status_idx" ON "shift_swap_request"("organizationId", "requesterStaffId", "status");

CREATE INDEX "shift_swap_request_organizationId_targetStaffId_status_idx" ON "shift_swap_request"("organizationId", "targetStaffId", "status");

CREATE INDEX "staff_attendance_log_organizationId_staffId_clockInAt_idx" ON "staff_attendance_log"("organizationId", "staffId", "clockInAt");

CREATE INDEX "staff_attendance_log_organizationId_shiftId_idx" ON "staff_attendance_log"("organizationId", "shiftId");

CREATE INDEX "staff_attendance_log_organizationId_status_idx" ON "staff_attendance_log"("organizationId", "status");

CREATE INDEX "staff_attendance_log_organizationId_approvalStatus_clockInA_idx" ON "staff_attendance_log"("organizationId", "approvalStatus", "clockInAt");

CREATE INDEX "staff_attendance_log_organizationId_timesheetPeriodId_idx" ON "staff_attendance_log"("organizationId", "timesheetPeriodId");

CREATE INDEX "work_item_organizationId_status_priority_idx" ON "work_item"("organizationId", "status", "priority");

CREATE INDEX "work_item_organizationId_assignedStaffId_status_idx" ON "work_item"("organizationId", "assignedStaffId", "status");

CREATE INDEX "work_item_organizationId_sourceType_status_idx" ON "work_item"("organizationId", "sourceType", "status");

CREATE INDEX "work_item_organizationId_productionBatchId_idx" ON "work_item"("organizationId", "productionBatchId");

CREATE INDEX "work_item_organizationId_productionOperationId_idx" ON "work_item"("organizationId", "productionOperationId");

CREATE INDEX "work_item_organizationId_staffJobId_idx" ON "work_item"("organizationId", "staffJobId");

CREATE INDEX "work_item_organizationId_dueAt_idx" ON "work_item"("organizationId", "dueAt");

CREATE UNIQUE INDEX "work_item_organizationId_itemNumber_key" ON "work_item"("organizationId", "itemNumber");

CREATE UNIQUE INDEX "shift_attendance_policy_organizationId_key" ON "shift_attendance_policy"("organizationId");

CREATE INDEX "shift_handover_organizationId_shiftId_idx" ON "shift_handover"("organizationId", "shiftId");

CREATE INDEX "shift_handover_organizationId_status_createdAt_idx" ON "shift_handover"("organizationId", "status", "createdAt");

CREATE INDEX "timesheet_period_organizationId_status_fromDate_idx" ON "timesheet_period"("organizationId", "status", "fromDate");

CREATE UNIQUE INDEX "timesheet_period_organizationId_code_key" ON "timesheet_period"("organizationId", "code");

CREATE INDEX "work_item_dependency_organizationId_dependsOnWorkItemId_idx" ON "work_item_dependency"("organizationId", "dependsOnWorkItemId");

CREATE UNIQUE INDEX "work_item_dependency_workItemId_dependsOnWorkItemId_key" ON "work_item_dependency"("workItemId", "dependsOnWorkItemId");

CREATE INDEX "work_item_time_entry_organizationId_workItemId_idx" ON "work_item_time_entry"("organizationId", "workItemId");

CREATE INDEX "work_item_time_entry_organizationId_staffId_isRunning_idx" ON "work_item_time_entry"("organizationId", "staffId", "isRunning");

CREATE INDEX "work_item_comment_organizationId_workItemId_createdAt_idx" ON "work_item_comment"("organizationId", "workItemId", "createdAt");

CREATE UNIQUE INDEX "performance_scoring_config_organizationId_key" ON "performance_scoring_config"("organizationId");

CREATE INDEX "performance_review_cycle_organizationId_status_periodStart_idx" ON "performance_review_cycle"("organizationId", "status", "periodStart");

CREATE UNIQUE INDEX "performance_review_cycle_organizationId_code_key" ON "performance_review_cycle"("organizationId", "code");

CREATE INDEX "performance_review_organizationId_staffId_status_idx" ON "performance_review"("organizationId", "staffId", "status");

CREATE INDEX "performance_review_organizationId_cycleId_status_idx" ON "performance_review"("organizationId", "cycleId", "status");

CREATE UNIQUE INDEX "performance_review_organizationId_reviewNumber_key" ON "performance_review"("organizationId", "reviewNumber");

CREATE UNIQUE INDEX "performance_review_cycleId_staffId_key" ON "performance_review"("cycleId", "staffId");

CREATE INDEX "performance_goal_organizationId_staffId_status_idx" ON "performance_goal"("organizationId", "staffId", "status");

CREATE INDEX "performance_goal_organizationId_cycleId_idx" ON "performance_goal"("organizationId", "cycleId");

CREATE UNIQUE INDEX "device_setup_token_setupCodeHash_key" ON "device_setup_token"("setupCodeHash");

CREATE UNIQUE INDEX "device_setup_token_setupTokenHash_key" ON "device_setup_token"("setupTokenHash");

CREATE INDEX "device_setup_token_organizationId_deviceId_idx" ON "device_setup_token"("organizationId", "deviceId");

CREATE INDEX "device_setup_token_expiresAt_idx" ON "device_setup_token"("expiresAt");

CREATE UNIQUE INDEX "staff_device_credential_staffId_key" ON "staff_device_credential"("staffId");

CREATE INDEX "staff_device_credential_organizationId_isActive_idx" ON "staff_device_credential"("organizationId", "isActive");

CREATE UNIQUE INDEX "staff_device_credential_organizationId_badgeCodeHash_key" ON "staff_device_credential"("organizationId", "badgeCodeHash");

CREATE UNIQUE INDEX "device_check_in_session_sessionTokenPrefix_key" ON "device_check_in_session"("sessionTokenPrefix");

CREATE UNIQUE INDEX "device_check_in_session_sessionTokenHash_key" ON "device_check_in_session"("sessionTokenHash");

CREATE INDEX "device_check_in_session_organizationId_deviceId_status_idx" ON "device_check_in_session"("organizationId", "deviceId", "status");

CREATE INDEX "device_check_in_session_organizationId_staffId_status_idx" ON "device_check_in_session"("organizationId", "staffId", "status");

CREATE INDEX "device_check_in_session_expiresAt_idx" ON "device_check_in_session"("expiresAt");

CREATE INDEX "customer_account_organizationId_customerId_idx" ON "customer_account"("organizationId", "customerId");

CREATE INDEX "customer_account_organizationId_status_idx" ON "customer_account"("organizationId", "status");

CREATE UNIQUE INDEX "customer_account_organizationId_email_key" ON "customer_account"("organizationId", "email");

CREATE UNIQUE INDEX "customer_account_organizationId_phone_key" ON "customer_account"("organizationId", "phone");

CREATE UNIQUE INDEX "customer_session_refreshTokenHash_key" ON "customer_session"("refreshTokenHash");

CREATE INDEX "customer_session_organizationId_customerAccountId_revokedAt_idx" ON "customer_session"("organizationId", "customerAccountId", "revokedAt");

CREATE INDEX "customer_session_organizationId_tokenFamilyId_idx" ON "customer_session"("organizationId", "tokenFamilyId");

CREATE INDEX "customer_session_expiresAt_idx" ON "customer_session"("expiresAt");

CREATE INDEX "customer_otp_challenge_organizationId_channel_identifier_pu_idx" ON "customer_otp_challenge"("organizationId", "channel", "identifier", "purpose", "expiresAt");

CREATE INDEX "customer_otp_challenge_organizationId_customerAccountId_idx" ON "customer_otp_challenge"("organizationId", "customerAccountId");

CREATE INDEX "customer_otp_challenge_expiresAt_idx" ON "customer_otp_challenge"("expiresAt");

CREATE UNIQUE INDEX "organization_workflow_policy_temporalScheduleId_key" ON "organization_workflow_policy"("temporalScheduleId");

CREATE INDEX "organization_workflow_policy_organizationId_isEnabled_idx" ON "organization_workflow_policy"("organizationId", "isEnabled");

CREATE UNIQUE INDEX "organization_workflow_policy_organizationId_workflowType_key" ON "organization_workflow_policy"("organizationId", "workflowType");

CREATE UNIQUE INDEX "organization_workflow_run_workflowId_key" ON "organization_workflow_run"("workflowId");

CREATE INDEX "organization_workflow_run_organizationId_workflowType_start_idx" ON "organization_workflow_run"("organizationId", "workflowType", "startedAt");

CREATE INDEX "organization_workflow_run_organizationId_status_idx" ON "organization_workflow_run"("organizationId", "status");

CREATE INDEX "organization_workflow_run_organizationId_entityType_entityI_idx" ON "organization_workflow_run"("organizationId", "entityType", "entityId");

CREATE INDEX "capacity_policy_organizationId_isActive_idx" ON "capacity_policy"("organizationId", "isActive");

CREATE INDEX "capacity_policy_organizationId_locationId_workCenterId_idx" ON "capacity_policy"("organizationId", "locationId", "workCenterId");

CREATE UNIQUE INDEX "capacity_policy_organizationId_code_key" ON "capacity_policy"("organizationId", "code");

CREATE INDEX "order_capacity_reservation_organizationId_locationId_status_idx" ON "order_capacity_reservation"("organizationId", "locationId", "status", "slotStart", "slotEnd");

CREATE INDEX "order_capacity_reservation_organizationId_orderId_status_idx" ON "order_capacity_reservation"("organizationId", "orderId", "status");

CREATE INDEX "order_capacity_reservation_organizationId_capacityPolicyId_idx" ON "order_capacity_reservation"("organizationId", "capacityPolicyId");

CREATE UNIQUE INDEX "mcp_security_policy_organizationId_key" ON "mcp_security_policy"("organizationId");

CREATE INDEX "mcp_client_rule_organizationId_principalType_isActive_idx" ON "mcp_client_rule"("organizationId", "principalType", "isActive");

CREATE UNIQUE INDEX "mcp_client_rule_organizationId_oauthClientId_key" ON "mcp_client_rule"("organizationId", "oauthClientId");

CREATE UNIQUE INDEX "mcp_client_rule_organizationId_patId_key" ON "mcp_client_rule"("organizationId", "patId");

CREATE INDEX "mcp_action_record_organizationId_status_createdAt_idx" ON "mcp_action_record"("organizationId", "status", "createdAt");

CREATE INDEX "mcp_action_record_organizationId_toolName_idx" ON "mcp_action_record"("organizationId", "toolName");

CREATE INDEX "mcp_action_record_organizationId_oauthClientId_idx" ON "mcp_action_record"("organizationId", "oauthClientId");

CREATE INDEX "mcp_action_record_organizationId_patId_idx" ON "mcp_action_record"("organizationId", "patId");

CREATE UNIQUE INDEX "mcp_action_record_organizationId_actionNumber_key" ON "mcp_action_record"("organizationId", "actionNumber");

-- AddForeignKey
ALTER TABLE "passkey" ADD CONSTRAINT "passkey_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_purchase_order" ADD CONSTRAINT "customer_purchase_order_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_purchase_order" ADD CONSTRAINT "customer_purchase_order_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "customer_purchase_order_line" ADD CONSTRAINT "customer_purchase_order_line_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_purchase_order_line" ADD CONSTRAINT "customer_purchase_order_line_customerPurchaseOrderId_fkey" FOREIGN KEY ("customerPurchaseOrderId") REFERENCES "customer_purchase_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_purchase_order_line" ADD CONSTRAINT "customer_purchase_order_line_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "sales_order" ADD CONSTRAINT "sales_order_customerPurchaseOrderId_fkey" FOREIGN KEY ("customerPurchaseOrderId") REFERENCES "customer_purchase_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "sales_invoice" ADD CONSTRAINT "sales_invoice_customerPurchaseOrderId_fkey" FOREIGN KEY ("customerPurchaseOrderId") REFERENCES "customer_purchase_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_vehicle" ADD CONSTRAINT "delivery_vehicle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_vehicle" ADD CONSTRAINT "delivery_vehicle_homeLocationId_fkey" FOREIGN KEY ("homeLocationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_run" ADD CONSTRAINT "delivery_run_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_run" ADD CONSTRAINT "delivery_run_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "delivery_run" ADD CONSTRAINT "delivery_run_driverStaffId_fkey" FOREIGN KEY ("driverStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_run" ADD CONSTRAINT "delivery_run_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "delivery_vehicle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_run_stop" ADD CONSTRAINT "delivery_run_stop_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_run_stop" ADD CONSTRAINT "delivery_run_stop_runId_fkey" FOREIGN KEY ("runId") REFERENCES "delivery_run"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_run_stop" ADD CONSTRAINT "delivery_run_stop_fulfillmentId_fkey" FOREIGN KEY ("fulfillmentId") REFERENCES "order_fulfillment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_carrier" ADD CONSTRAINT "delivery_carrier_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "third_party_shipment" ADD CONSTRAINT "third_party_shipment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "third_party_shipment" ADD CONSTRAINT "third_party_shipment_fulfillmentId_fkey" FOREIGN KEY ("fulfillmentId") REFERENCES "order_fulfillment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "third_party_shipment" ADD CONSTRAINT "third_party_shipment_carrierId_fkey" FOREIGN KEY ("carrierId") REFERENCES "delivery_carrier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "third_party_shipment" ADD CONSTRAINT "third_party_shipment_labelStoredObjectId_fkey" FOREIGN KEY ("labelStoredObjectId") REFERENCES "stored_object"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_webhook_event" ADD CONSTRAINT "delivery_webhook_event_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_webhook_event" ADD CONSTRAINT "delivery_webhook_event_carrierId_fkey" FOREIGN KEY ("carrierId") REFERENCES "delivery_carrier"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_webhook_event" ADD CONSTRAINT "delivery_webhook_event_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "third_party_shipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_attempt" ADD CONSTRAINT "delivery_attempt_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_attempt" ADD CONSTRAINT "delivery_attempt_fulfillmentId_fkey" FOREIGN KEY ("fulfillmentId") REFERENCES "order_fulfillment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_attempt" ADD CONSTRAINT "delivery_attempt_runStopId_fkey" FOREIGN KEY ("runStopId") REFERENCES "delivery_run_stop"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_attempt" ADD CONSTRAINT "delivery_attempt_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "third_party_shipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_attempt" ADD CONSTRAINT "delivery_attempt_photoAttachmentId_fkey" FOREIGN KEY ("photoAttachmentId") REFERENCES "document_attachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_proof" ADD CONSTRAINT "delivery_proof_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_proof" ADD CONSTRAINT "delivery_proof_fulfillmentId_fkey" FOREIGN KEY ("fulfillmentId") REFERENCES "order_fulfillment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_proof" ADD CONSTRAINT "delivery_proof_runStopId_fkey" FOREIGN KEY ("runStopId") REFERENCES "delivery_run_stop"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_proof" ADD CONSTRAINT "delivery_proof_shipmentId_fkey" FOREIGN KEY ("shipmentId") REFERENCES "third_party_shipment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_proof" ADD CONSTRAINT "delivery_proof_signatureAttachmentId_fkey" FOREIGN KEY ("signatureAttachmentId") REFERENCES "document_attachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "delivery_proof" ADD CONSTRAINT "delivery_proof_photoAttachmentId_fkey" FOREIGN KEY ("photoAttachmentId") REFERENCES "document_attachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "registered_device" ADD CONSTRAINT "registered_device_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "work_center"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "production_batch" ADD CONSTRAINT "production_batch_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "sales_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "production_batch" ADD CONSTRAINT "production_batch_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "sales_order_line"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "production_batch" ADD CONSTRAINT "production_batch_orderFulfillmentId_fkey" FOREIGN KEY ("orderFulfillmentId") REFERENCES "order_fulfillment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shift_template" ADD CONSTRAINT "shift_template_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "shift_template" ADD CONSTRAINT "shift_template_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shift_template" ADD CONSTRAINT "shift_template_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shift_template" ADD CONSTRAINT "shift_template_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shift_template" ADD CONSTRAINT "shift_template_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "work_center"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_shift" ADD CONSTRAINT "staff_shift_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "staff_shift" ADD CONSTRAINT "staff_shift_shiftTemplateId_fkey" FOREIGN KEY ("shiftTemplateId") REFERENCES "shift_template"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_shift" ADD CONSTRAINT "staff_shift_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_shift" ADD CONSTRAINT "staff_shift_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_shift" ADD CONSTRAINT "staff_shift_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_shift" ADD CONSTRAINT "staff_shift_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_shift" ADD CONSTRAINT "staff_shift_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "work_center"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_shift" ADD CONSTRAINT "staff_shift_claimedByStaffId_fkey" FOREIGN KEY ("claimedByStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shift_swap_request" ADD CONSTRAINT "shift_swap_request_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "shift_swap_request" ADD CONSTRAINT "shift_swap_request_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "staff_shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "shift_swap_request" ADD CONSTRAINT "shift_swap_request_requesterStaffId_fkey" FOREIGN KEY ("requesterStaffId") REFERENCES "staff_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "shift_swap_request" ADD CONSTRAINT "shift_swap_request_targetStaffId_fkey" FOREIGN KEY ("targetStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shift_swap_request" ADD CONSTRAINT "shift_swap_request_targetShiftId_fkey" FOREIGN KEY ("targetShiftId") REFERENCES "staff_shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_attendance_log" ADD CONSTRAINT "staff_attendance_log_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "staff_attendance_log" ADD CONSTRAINT "staff_attendance_log_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "staff_attendance_log" ADD CONSTRAINT "staff_attendance_log_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "staff_shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_attendance_log" ADD CONSTRAINT "staff_attendance_log_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_attendance_log" ADD CONSTRAINT "staff_attendance_log_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "work_center"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_attendance_log" ADD CONSTRAINT "staff_attendance_log_registeredDeviceId_fkey" FOREIGN KEY ("registeredDeviceId") REFERENCES "registered_device"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "staff_attendance_log" ADD CONSTRAINT "staff_attendance_log_timesheetPeriodId_fkey" FOREIGN KEY ("timesheetPeriodId") REFERENCES "timesheet_period"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_teamId_fkey" FOREIGN KEY ("teamId") REFERENCES "team"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_assignedStaffId_fkey" FOREIGN KEY ("assignedStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_createdByStaffId_fkey" FOREIGN KEY ("createdByStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_staffShiftId_fkey" FOREIGN KEY ("staffShiftId") REFERENCES "staff_shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "work_center"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_productionBatchId_fkey" FOREIGN KEY ("productionBatchId") REFERENCES "production_batch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_productionOperationId_fkey" FOREIGN KEY ("productionOperationId") REFERENCES "production_operation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_staffJobId_fkey" FOREIGN KEY ("staffJobId") REFERENCES "staff_job"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_fulfillmentId_fkey" FOREIGN KEY ("fulfillmentId") REFERENCES "order_fulfillment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "sales_order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_parentWorkItemId_fkey" FOREIGN KEY ("parentWorkItemId") REFERENCES "work_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item" ADD CONSTRAINT "work_item_submittedByStaffId_fkey" FOREIGN KEY ("submittedByStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shift_attendance_policy" ADD CONSTRAINT "shift_attendance_policy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "shift_handover" ADD CONSTRAINT "shift_handover_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "shift_handover" ADD CONSTRAINT "shift_handover_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "staff_shift"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "shift_handover" ADD CONSTRAINT "shift_handover_submittedByStaffId_fkey" FOREIGN KEY ("submittedByStaffId") REFERENCES "staff_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "shift_handover" ADD CONSTRAINT "shift_handover_targetNextShiftId_fkey" FOREIGN KEY ("targetNextShiftId") REFERENCES "staff_shift"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shift_handover" ADD CONSTRAINT "shift_handover_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "shift_handover" ADD CONSTRAINT "shift_handover_acknowledgedByStaffId_fkey" FOREIGN KEY ("acknowledgedByStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "timesheet_period" ADD CONSTRAINT "timesheet_period_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "timesheet_period" ADD CONSTRAINT "timesheet_period_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "timesheet_period" ADD CONSTRAINT "timesheet_period_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item_dependency" ADD CONSTRAINT "work_item_dependency_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_item_dependency" ADD CONSTRAINT "work_item_dependency_workItemId_fkey" FOREIGN KEY ("workItemId") REFERENCES "work_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_item_dependency" ADD CONSTRAINT "work_item_dependency_dependsOnWorkItemId_fkey" FOREIGN KEY ("dependsOnWorkItemId") REFERENCES "work_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_item_time_entry" ADD CONSTRAINT "work_item_time_entry_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_item_time_entry" ADD CONSTRAINT "work_item_time_entry_workItemId_fkey" FOREIGN KEY ("workItemId") REFERENCES "work_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_item_time_entry" ADD CONSTRAINT "work_item_time_entry_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_item_time_entry" ADD CONSTRAINT "work_item_time_entry_productionTimeLogId_fkey" FOREIGN KEY ("productionTimeLogId") REFERENCES "production_time_log"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "work_item_comment" ADD CONSTRAINT "work_item_comment_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_item_comment" ADD CONSTRAINT "work_item_comment_workItemId_fkey" FOREIGN KEY ("workItemId") REFERENCES "work_item"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "work_item_comment" ADD CONSTRAINT "work_item_comment_authorStaffId_fkey" FOREIGN KEY ("authorStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "performance_scoring_config" ADD CONSTRAINT "performance_scoring_config_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "performance_review_cycle" ADD CONSTRAINT "performance_review_cycle_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "performance_review_cycle" ADD CONSTRAINT "performance_review_cycle_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "performance_review" ADD CONSTRAINT "performance_review_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "performance_review" ADD CONSTRAINT "performance_review_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "performance_review_cycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "performance_review" ADD CONSTRAINT "performance_review_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "performance_review" ADD CONSTRAINT "performance_review_reviewerStaffId_fkey" FOREIGN KEY ("reviewerStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "performance_goal" ADD CONSTRAINT "performance_goal_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "performance_goal" ADD CONSTRAINT "performance_goal_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "performance_goal" ADD CONSTRAINT "performance_goal_cycleId_fkey" FOREIGN KEY ("cycleId") REFERENCES "performance_review_cycle"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "device_setup_token" ADD CONSTRAINT "device_setup_token_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "device_setup_token" ADD CONSTRAINT "device_setup_token_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "registered_device"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "staff_device_credential" ADD CONSTRAINT "staff_device_credential_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "staff_device_credential" ADD CONSTRAINT "staff_device_credential_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "device_check_in_session" ADD CONSTRAINT "device_check_in_session_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "device_check_in_session" ADD CONSTRAINT "device_check_in_session_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "registered_device"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "device_check_in_session" ADD CONSTRAINT "device_check_in_session_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "staff_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "device_check_in_session" ADD CONSTRAINT "device_check_in_session_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "customer_account" ADD CONSTRAINT "customer_account_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_account" ADD CONSTRAINT "customer_account_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_session" ADD CONSTRAINT "customer_session_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_session" ADD CONSTRAINT "customer_session_customerAccountId_fkey" FOREIGN KEY ("customerAccountId") REFERENCES "customer_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_otp_challenge" ADD CONSTRAINT "customer_otp_challenge_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "customer_otp_challenge" ADD CONSTRAINT "customer_otp_challenge_customerAccountId_fkey" FOREIGN KEY ("customerAccountId") REFERENCES "customer_account"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "organization_workflow_policy" ADD CONSTRAINT "organization_workflow_policy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "organization_workflow_run" ADD CONSTRAINT "organization_workflow_run_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "capacity_policy" ADD CONSTRAINT "capacity_policy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "capacity_policy" ADD CONSTRAINT "capacity_policy_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "capacity_policy" ADD CONSTRAINT "capacity_policy_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "work_center"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "order_capacity_reservation" ADD CONSTRAINT "order_capacity_reservation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "order_capacity_reservation" ADD CONSTRAINT "order_capacity_reservation_capacityPolicyId_fkey" FOREIGN KEY ("capacityPolicyId") REFERENCES "capacity_policy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "order_capacity_reservation" ADD CONSTRAINT "order_capacity_reservation_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "sales_order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "order_capacity_reservation" ADD CONSTRAINT "order_capacity_reservation_orderFulfillmentId_fkey" FOREIGN KEY ("orderFulfillmentId") REFERENCES "order_fulfillment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "order_capacity_reservation" ADD CONSTRAINT "order_capacity_reservation_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "location"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "order_capacity_reservation" ADD CONSTRAINT "order_capacity_reservation_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "work_center"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "mcp_security_policy" ADD CONSTRAINT "mcp_security_policy_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mcp_client_rule" ADD CONSTRAINT "mcp_client_rule_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mcp_client_rule" ADD CONSTRAINT "mcp_client_rule_oauthClientId_fkey" FOREIGN KEY ("oauthClientId") REFERENCES "oauth_client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mcp_client_rule" ADD CONSTRAINT "mcp_client_rule_patId_fkey" FOREIGN KEY ("patId") REFERENCES "personal_access_token"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "mcp_action_record" ADD CONSTRAINT "mcp_action_record_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

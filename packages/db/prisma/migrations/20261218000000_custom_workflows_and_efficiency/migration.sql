ALTER TYPE "WorkflowAutomationType" ADD VALUE IF NOT EXISTS 'CUSTOM_RULE';

CREATE TABLE IF NOT EXISTS "organization_custom_workflow" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL DEFAULT 'OPERATIONS',
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "triggerType" TEXT NOT NULL DEFAULT 'MANUAL',
    "scheduleEnabled" BOOLEAN NOT NULL DEFAULT false,
    "cronExpression" TEXT,
    "intervalMinutes" INTEGER,
    "timezone" TEXT NOT NULL DEFAULT 'UTC',
    "temporalScheduleId" TEXT,
    "conditions" JSONB,
    "steps" JSONB NOT NULL,
    "dedupeWindowSeconds" INTEGER NOT NULL DEFAULT 300,
    "lastTriggeredAt" TIMESTAMP(3),
    "lastCompletedAt" TIMESTAMP(3),
    "lastStatus" "WorkflowExecutionStatus",
    "lastError" TEXT,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organization_custom_workflow_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "organization_custom_workflow_temporalScheduleId_key"
    ON "organization_custom_workflow"("temporalScheduleId");
CREATE UNIQUE INDEX IF NOT EXISTS "organization_custom_workflow_organizationId_code_key"
    ON "organization_custom_workflow"("organizationId", "code");
CREATE INDEX IF NOT EXISTS "organization_custom_workflow_organizationId_isEnabled_idx"
    ON "organization_custom_workflow"("organizationId", "isEnabled");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM information_schema.table_constraints
    WHERE constraint_name = 'organization_custom_workflow_organizationId_fkey'
  ) THEN
    ALTER TABLE "organization_custom_workflow"
      ADD CONSTRAINT "organization_custom_workflow_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "organization"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Additive migration: Recipe & Routing Operation task/subtask templates,
-- production batch tasks, and immutable task accountability event log.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ProductionTaskSourceType') THEN
    CREATE TYPE "ProductionTaskSourceType" AS ENUM ('RECIPE', 'ROUTING_OPERATION', 'AD_HOC');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ProductionBatchTaskStatus') THEN
    CREATE TYPE "ProductionBatchTaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'DONE', 'WAIVED', 'CANCELLED');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'ProductionBatchTaskEventType') THEN
    CREATE TYPE "ProductionBatchTaskEventType" AS ENUM (
      'CREATED',
      'ASSIGNED',
      'REASSIGNED',
      'STARTED',
      'COMPLETED',
      'REOPENED',
      'WAIVED',
      'UPDATED',
      'SYNCED_FROM_WORKITEM'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "production_task_template" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "bomId" TEXT,
  "routingOperationId" TEXT,
  "parentTemplateId" TEXT,
  "sequence" INTEGER NOT NULL DEFAULT 1,
  "title" TEXT NOT NULL,
  "instructions" TEXT,
  "estimatedMinutes" INTEGER NOT NULL DEFAULT 0,
  "isRequired" BOOLEAN NOT NULL DEFAULT true,
  "defaultRoleHint" TEXT,
  "isActive" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "production_task_template_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "production_task_template_organizationId_bomId_isActive_idx"
  ON "production_task_template"("organizationId", "bomId", "isActive");
CREATE INDEX IF NOT EXISTS "production_task_template_organizationId_routingOperationId_isActive_idx"
  ON "production_task_template"("organizationId", "routingOperationId", "isActive");
CREATE INDEX IF NOT EXISTS "production_task_template_parentTemplateId_sequence_idx"
  ON "production_task_template"("parentTemplateId", "sequence");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_task_template_organizationId_fkey') THEN
    ALTER TABLE "production_task_template"
      ADD CONSTRAINT "production_task_template_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_task_template_bomId_fkey') THEN
    ALTER TABLE "production_task_template"
      ADD CONSTRAINT "production_task_template_bomId_fkey"
      FOREIGN KEY ("bomId") REFERENCES "bill_of_material"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_task_template_routingOperationId_fkey') THEN
    ALTER TABLE "production_task_template"
      ADD CONSTRAINT "production_task_template_routingOperationId_fkey"
      FOREIGN KEY ("routingOperationId") REFERENCES "routing_operation"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_task_template_parentTemplateId_fkey') THEN
    ALTER TABLE "production_task_template"
      ADD CONSTRAINT "production_task_template_parentTemplateId_fkey"
      FOREIGN KEY ("parentTemplateId") REFERENCES "production_task_template"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "production_batch_task" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "productionBatchId" TEXT NOT NULL,
  "productionOperationId" TEXT,
  "sourceTemplateId" TEXT,
  "parentTaskId" TEXT,
  "sourceType" "ProductionTaskSourceType" NOT NULL DEFAULT 'RECIPE',
  "sequence" INTEGER NOT NULL DEFAULT 1,
  "title" TEXT NOT NULL,
  "instructions" TEXT,
  "estimatedMinutes" INTEGER NOT NULL DEFAULT 0,
  "isRequired" BOOLEAN NOT NULL DEFAULT true,
  "status" "ProductionBatchTaskStatus" NOT NULL DEFAULT 'TODO',
  "assignedStaffId" TEXT,
  "assignedByUserId" TEXT,
  "assignedAt" TIMESTAMP(3),
  "dueAt" TIMESTAMP(3),
  "startedAt" TIMESTAMP(3),
  "completedAt" TIMESTAMP(3),
  "completedByStaffId" TEXT,
  "completedByUserId" TEXT,
  "completionNotes" TEXT,
  "waivedByUserId" TEXT,
  "waivedAt" TIMESTAMP(3),
  "waivedReason" TEXT,
  "workItemId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "production_batch_task_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "production_batch_task_organizationId_productionBatchId_status_idx"
  ON "production_batch_task"("organizationId", "productionBatchId", "status");
CREATE INDEX IF NOT EXISTS "production_batch_task_organizationId_productionOperationId_idx"
  ON "production_batch_task"("organizationId", "productionOperationId");
CREATE INDEX IF NOT EXISTS "production_batch_task_organizationId_assignedStaffId_status_idx"
  ON "production_batch_task"("organizationId", "assignedStaffId", "status");
CREATE INDEX IF NOT EXISTS "production_batch_task_parentTaskId_sequence_idx"
  ON "production_batch_task"("parentTaskId", "sequence");
CREATE INDEX IF NOT EXISTS "production_batch_task_workItemId_idx"
  ON "production_batch_task"("workItemId");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_organizationId_fkey') THEN
    ALTER TABLE "production_batch_task"
      ADD CONSTRAINT "production_batch_task_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_productionBatchId_fkey') THEN
    ALTER TABLE "production_batch_task"
      ADD CONSTRAINT "production_batch_task_productionBatchId_fkey"
      FOREIGN KEY ("productionBatchId") REFERENCES "production_batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_productionOperationId_fkey') THEN
    ALTER TABLE "production_batch_task"
      ADD CONSTRAINT "production_batch_task_productionOperationId_fkey"
      FOREIGN KEY ("productionOperationId") REFERENCES "production_operation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_sourceTemplateId_fkey') THEN
    ALTER TABLE "production_batch_task"
      ADD CONSTRAINT "production_batch_task_sourceTemplateId_fkey"
      FOREIGN KEY ("sourceTemplateId") REFERENCES "production_task_template"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_parentTaskId_fkey') THEN
    ALTER TABLE "production_batch_task"
      ADD CONSTRAINT "production_batch_task_parentTaskId_fkey"
      FOREIGN KEY ("parentTaskId") REFERENCES "production_batch_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_assignedStaffId_fkey') THEN
    ALTER TABLE "production_batch_task"
      ADD CONSTRAINT "production_batch_task_assignedStaffId_fkey"
      FOREIGN KEY ("assignedStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_completedByStaffId_fkey') THEN
    ALTER TABLE "production_batch_task"
      ADD CONSTRAINT "production_batch_task_completedByStaffId_fkey"
      FOREIGN KEY ("completedByStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_workItemId_fkey') THEN
    ALTER TABLE "production_batch_task"
      ADD CONSTRAINT "production_batch_task_workItemId_fkey"
      FOREIGN KEY ("workItemId") REFERENCES "work_item"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "production_batch_task_event" (
  "id" TEXT NOT NULL,
  "organizationId" TEXT NOT NULL,
  "batchTaskId" TEXT NOT NULL,
  "productionBatchId" TEXT NOT NULL,
  "eventType" "ProductionBatchTaskEventType" NOT NULL,
  "actorUserId" TEXT,
  "actorStaffId" TEXT,
  "fromStaffId" TEXT,
  "toStaffId" TEXT,
  "fromStatus" "ProductionBatchTaskStatus",
  "toStatus" "ProductionBatchTaskStatus",
  "note" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "production_batch_task_event_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "production_batch_task_event_organizationId_batchTaskId_createdAt_idx"
  ON "production_batch_task_event"("organizationId", "batchTaskId", "createdAt");
CREATE INDEX IF NOT EXISTS "production_batch_task_event_organizationId_productionBatchId_createdAt_idx"
  ON "production_batch_task_event"("organizationId", "productionBatchId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_event_organizationId_fkey') THEN
    ALTER TABLE "production_batch_task_event"
      ADD CONSTRAINT "production_batch_task_event_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_event_batchTaskId_fkey') THEN
    ALTER TABLE "production_batch_task_event"
      ADD CONSTRAINT "production_batch_task_event_batchTaskId_fkey"
      FOREIGN KEY ("batchTaskId") REFERENCES "production_batch_task"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_event_productionBatchId_fkey') THEN
    ALTER TABLE "production_batch_task_event"
      ADD CONSTRAINT "production_batch_task_event_productionBatchId_fkey"
      FOREIGN KEY ("productionBatchId") REFERENCES "production_batch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_event_actorStaffId_fkey') THEN
    ALTER TABLE "production_batch_task_event"
      ADD CONSTRAINT "production_batch_task_event_actorStaffId_fkey"
      FOREIGN KEY ("actorStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_event_fromStaffId_fkey') THEN
    ALTER TABLE "production_batch_task_event"
      ADD CONSTRAINT "production_batch_task_event_fromStaffId_fkey"
      FOREIGN KEY ("fromStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_task_event_toStaffId_fkey') THEN
    ALTER TABLE "production_batch_task_event"
      ADD CONSTRAINT "production_batch_task_event_toStaffId_fkey"
      FOREIGN KEY ("toStaffId") REFERENCES "staff_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

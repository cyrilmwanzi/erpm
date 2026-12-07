-- CreateTable
CREATE TABLE IF NOT EXISTS "product_workflow_profile" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "itemId" TEXT,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "matchCriteria" JSONB,
    "standardRoutingId" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_workflow_profile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "product_workflow_operation" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "profileId" TEXT NOT NULL,
    "workCenterId" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "operationCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "setupMinutes" INTEGER NOT NULL DEFAULT 0,
    "runMinutesPerUnit" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "requiresQcGate" BOOLEAN NOT NULL DEFAULT false,
    "qcChecklistTemplate" JSONB,
    "instructions" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_workflow_operation_pkey" PRIMARY KEY ("id")
);

-- AlterTable production_batch
ALTER TABLE "production_batch" ADD COLUMN IF NOT EXISTS "workflowProfileId" TEXT;

-- AlterTable production_operation
ALTER TABLE "production_operation" ADD COLUMN IF NOT EXISTS "productWorkflowOperationId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "product_workflow_profile_organizationId_code_key" ON "product_workflow_profile"("organizationId", "code");
CREATE INDEX IF NOT EXISTS "product_workflow_profile_organizationId_itemId_isActive_priority_idx" ON "product_workflow_profile"("organizationId", "itemId", "isActive", "priority");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "product_workflow_operation_profileId_sequence_key" ON "product_workflow_operation"("profileId", "sequence");
CREATE INDEX IF NOT EXISTS "product_workflow_operation_organizationId_profileId_idx" ON "product_workflow_operation"("organizationId", "profileId");
CREATE INDEX IF NOT EXISTS "product_workflow_operation_organizationId_workCenterId_idx" ON "product_workflow_operation"("organizationId", "workCenterId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "production_batch_organizationId_workflowProfileId_idx" ON "production_batch"("organizationId", "workflowProfileId");
CREATE INDEX IF NOT EXISTS "production_operation_organizationId_productWorkflowOperationId_idx" ON "production_operation"("organizationId", "productWorkflowOperationId");

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_workflow_profile_organizationId_fkey') THEN
        ALTER TABLE "product_workflow_profile" ADD CONSTRAINT "product_workflow_profile_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_workflow_profile_itemId_fkey') THEN
        ALTER TABLE "product_workflow_profile" ADD CONSTRAINT "product_workflow_profile_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "item"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_workflow_operation_organizationId_fkey') THEN
        ALTER TABLE "product_workflow_operation" ADD CONSTRAINT "product_workflow_operation_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_workflow_operation_profileId_fkey') THEN
        ALTER TABLE "product_workflow_operation" ADD CONSTRAINT "product_workflow_operation_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "product_workflow_profile"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_workflow_operation_workCenterId_fkey') THEN
        ALTER TABLE "product_workflow_operation" ADD CONSTRAINT "product_workflow_operation_workCenterId_fkey" FOREIGN KEY ("workCenterId") REFERENCES "work_center"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batch_workflowProfileId_fkey') THEN
        ALTER TABLE "production_batch" ADD CONSTRAINT "production_batch_workflowProfileId_fkey" FOREIGN KEY ("workflowProfileId") REFERENCES "product_workflow_profile"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_operation_productWorkflowOperationId_fkey') THEN
        ALTER TABLE "production_operation" ADD CONSTRAINT "production_operation_productWorkflowOperationId_fkey" FOREIGN KEY ("productWorkflowOperationId") REFERENCES "product_workflow_operation"("id") ON DELETE SET NULL ON UPDATE CASCADE;
    END IF;
END $$;

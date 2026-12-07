-- Extend enums for Pre-Order Production, Restock Pause, and Staff Scheduling Workflow
ALTER TYPE "OrderPlanningStatus" ADD VALUE IF NOT EXISTS 'AWAITING_RESTOCK';
ALTER TYPE "WorkflowAutomationType" ADD VALUE IF NOT EXISTS 'PREORDER_PRODUCTION';

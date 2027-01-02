import { Toaster } from "sonner";
import { Loader2 } from "lucide-react";
import { TooltipProvider } from "@scace/ui/tooltip";
import { ScaceProvider, useScace } from "@/src/store/useScaceStore";
import { AppShell } from "@/src/components/layout/AppShell";
import { SetupPage } from "@/src/pages/SetupPage";
import { SignInPage } from "@/src/pages/SignInPage";
import { NotFoundPage } from "@/src/pages/NotFoundPage";
import { ShortageBoardPage } from "@/src/pages/ShortageBoardPage";
import { MaterialShortageBlockerDialog } from "@/src/components/shared/MaterialShortageBlockerDialog";
import { TaskBlockerDialog } from "@/src/components/shared/TaskBlockerDialog";
import { FactoryCommandPage } from "@/src/pages/factory/FactoryCommandPage";
import { FactoryOrderDetailPage, FactoryOrdersPage } from "@/src/pages/factory/FactoryOrdersPages";
import {
  FactoryDispatchPage,
  FactoryOperatorPage,
  FactoryTaskDetailPage,
} from "@/src/pages/factory/FactoryDispatchOperatorPages";
import {
  FactoryBatchDetailPage,
  FactoryBatchesPage,
  FactoryQaDetailPage,
  FactoryQaPage,
} from "@/src/pages/factory/FactoryQaBatchesPages";
import {
  FactoryEngineeringPage,
  FactoryInventoryPage,
  FactoryLotDetailPage,
  FactorySpecDetailPage,
} from "@/src/pages/factory/FactoryEngInventoryPages";
import {
  FactoryApprovalDetailPage,
  FactoryApprovalsPage,
  FactoryFulfillmentDetailPage,
  FactoryFulfillmentPage,
  FactorySettingsPage,
  FactoryWorkflowDetailPage,
  FactoryWorkflowsPage,
} from "@/src/pages/factory/FactoryFulfillmentGovPages";
import {
  BakeryCommandPage,
  BakeryOrderDetailPage,
  BakeryOrdersPage,
} from "@/src/pages/bakery/BakeryCommandOrdersPages";
import {
  BakeryQaDetailPage,
  BakeryQaPage,
  BakerySchedulePage,
  BakeryStationPage,
} from "@/src/pages/bakery/BakeryScheduleStationQaPages";
import {
  BakeryBatchDetailPage,
  BakeryBatchesPage,
  BakeryNewBatchPage,
} from "@/src/pages/bakery/BakeryBatchesPages";
import {
  BakeryCreateRecipeSheetPage,
  BakeryFulfillmentPage,
  BakeryInventoryPage,
  BakeryRecipeDetailPage,
  BakeryRecipesPage,
  BakerySettingsPage,
} from "@/src/pages/bakery/BakeryRecipesInvSettingsPages";
import { isPublicRoute } from "@/src/lib/routing";

function ScaceRouter() {
  const {
    nav,
    authChecked,
    isAuthenticated,
    connection,
    shortageBlock,
    clearShortageBlock,
    taskBlock,
    clearTaskBlock,
    bumpTaskRefreshTick,
    navigate,
  } = useScace();

  if (nav.route === "setup") return <SetupPage />;
  if (nav.route === "not-found") return <NotFoundPage />;

  if (!authChecked) {
    return (
      <div className="min-h-screen bg-workspace flex items-center justify-center">
        <div className="flex items-center gap-2 text-xs text-muted-foreground font-mono">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          Checking session...
        </div>
      </div>
    );
  }

  if (nav.route === "signin" || (!isAuthenticated && !isPublicRoute(nav.route))) {
    return <SignInPage />;
  }

  if (isAuthenticated && !connection.orgId) {
    return <SetupPage />;
  }

  const renderPage = () => {
    switch (nav.route) {
      // Factory (21 screens)
      case "f-command":
        return <FactoryCommandPage />;
      case "f-orders":
        return <FactoryOrdersPage />;
      case "f-order-detail":
        return <FactoryOrderDetailPage orderId={nav.entityId} />;
      case "f-dispatch":
        return <FactoryDispatchPage />;
      case "f-operator":
        return <FactoryOperatorPage />;
      case "f-task-detail":
        return <FactoryTaskDetailPage taskId={nav.entityId} />;
      case "f-qa":
        return <FactoryQaPage />;
      case "f-qa-detail":
        return <FactoryQaDetailPage batchId={nav.entityId} />;
      case "f-batches":
        return <FactoryBatchesPage />;
      case "f-batch-detail":
        return <FactoryBatchDetailPage batchId={nav.entityId} />;
      case "f-engineering":
        return <FactoryEngineeringPage />;
      case "f-spec-detail":
        return <FactorySpecDetailPage specId={nav.entityId} />;
      case "f-inventory":
        return <FactoryInventoryPage />;
      case "f-lot-detail":
        return <FactoryLotDetailPage lotId={nav.entityId} />;
      case "f-shortages":
        return <ShortageBoardPage facility="factory" />;
      case "f-fulfillment":
        return <FactoryFulfillmentPage />;
      case "f-fulfillment-detail":
        return <FactoryFulfillmentDetailPage orderId={nav.entityId} />;
      case "f-approvals":
        return <FactoryApprovalsPage />;
      case "f-approval-detail":
        return <FactoryApprovalDetailPage approvalId={nav.entityId} />;
      case "f-workflows":
        return <FactoryWorkflowsPage />;
      case "f-workflow-detail":
        return <FactoryWorkflowDetailPage workflowId={nav.entityId} />;
      case "f-settings":
        return <FactorySettingsPage />;

      // Bakery (20 screens including Bakery-scoped governance)
      case "b-command":
        return <BakeryCommandPage />;
      case "b-orders":
        return <BakeryOrdersPage />;
      case "b-order-detail":
        return <BakeryOrderDetailPage orderId={nav.entityId} />;
      case "b-schedule":
        return <BakerySchedulePage />;
      case "b-station":
        return <BakeryStationPage />;
      case "b-qa":
        return <BakeryQaPage />;
      case "b-qa-detail":
        return <BakeryQaDetailPage batchId={nav.entityId} />;
      case "b-batches":
        return <BakeryBatchesPage />;
      case "b-batch-detail":
        return <BakeryBatchDetailPage batchId={nav.entityId} />;
      case "b-new-batch":
        return <BakeryNewBatchPage />;
      case "b-recipes":
        return <BakeryRecipesPage />;
      case "b-recipe-detail":
        return <BakeryRecipeDetailPage recipeId={nav.entityId} />;
      case "b-create-recipe":
        return <BakeryCreateRecipeSheetPage />;
      case "b-inventory":
        return <BakeryInventoryPage />;
      case "b-shortages":
        return <ShortageBoardPage facility="bakery" />;
      case "b-fulfillment":
        return <BakeryFulfillmentPage />;
      case "b-approvals":
        return <FactoryApprovalsPage />;
      case "b-approval-detail":
        return <FactoryApprovalDetailPage approvalId={nav.entityId} />;
      case "b-workflows":
        return <FactoryWorkflowsPage />;
      case "b-workflow-detail":
        return <FactoryWorkflowDetailPage workflowId={nav.entityId} />;
      case "b-settings":
        return <BakerySettingsPage />;

      default:
        return <NotFoundPage />;
    }
  };

  return (
    <AppShell>
      {renderPage()}
      <MaterialShortageBlockerDialog
        open={Boolean(shortageBlock)}
        onOpenChange={(open) => {
          if (!open) clearShortageBlock();
        }}
        targetLabel={shortageBlock?.targetLabel ?? "Batch"}
        shortages={shortageBlock?.shortages ?? []}
        onOpenInventory={() =>
          navigate(connection.facilityMode === "bakery" ? "b-inventory" : "f-inventory")
        }
      />
      <TaskBlockerDialog
        open={Boolean(taskBlock)}
        onOpenChange={(open) => {
          if (!open) clearTaskBlock();
        }}
        batchId={taskBlock?.batchId ?? ""}
        batchLabel={taskBlock?.targetLabel ?? "Batch"}
        blockingTasks={taskBlock?.blockingTasks ?? []}
        onResolved={bumpTaskRefreshTick}
        onRetryComplete={taskBlock?.retryFn}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <TooltipProvider delay={200}>
      <ScaceProvider>
        <ScaceRouter />
        <Toaster position="bottom-right" richColors closeButton />
      </ScaceProvider>
    </TooltipProvider>
  );
}

import {createFileRoute, Link} from '@tanstack/react-router';
import {CheckCircle2, ClipboardCheck, Factory} from 'lucide-react';
import {useState} from 'react';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import type {ProductionBatchItem} from '@/lib/types';
import {SEED_SITE_SETTINGS, SEED_SUITE_DATA} from '@/sanity/seed';
import {getSuiteDataFn} from '@/server/cms.functions';

export const Route = createFileRoute('/production')({
  loader: () => getSuiteDataFn(),
  head: () =>
    buildRouteHead({
      title: 'Vektor Production Floor — Recipe BOMs & Quality Yield',
      description:
        'Monitor manufacturing lines, automate raw-material BOM deductions, and approve batch quality control yield.',
      path: '/production',
    }),
  component: ProductionFloorPage,
});

function ProductionFloorPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const initialBatches = Array.isArray(loaderData?.suite?.productionBatches)
    ? loaderData.suite.productionBatches
    : SEED_SUITE_DATA.productionBatches;
  const [batches, setBatches] = useState<ProductionBatchItem[]>(initialBatches);

  const toggleIngredientDeducted = (batchId: string, ingName: string) => {
    setBatches((prev) =>
      prev.map((batch) =>
        batch.id === batchId
          ? {
              ...batch,
              ingredients: batch.ingredients.map((ing) =>
                ing.name === ingName ? {...ing, deducted: !ing.deducted} : ing,
              ),
            }
          : batch,
      ),
    );
  };

  const passBatchQc = (batchId: string) => {
    setBatches((prev) =>
      prev.map((batch) => (batch.id === batchId ? {...batch, status: 'Passed'} : batch)),
    );
  };

  return (
    <SiteLayout settings={settings} mainClassName="flex-1 bg-brand-surface-sage">
      <div className="mx-auto flex max-w-[1160px] flex-col gap-8 px-4 py-8 sm:px-8 sm:py-10 lg:px-12">
        <div className="border-brand-border flex flex-col justify-between gap-4 border-b pb-6 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-1">
            <div className="text-mono-sm text-brand-ink-muted flex items-center gap-2 font-mono">
              <Link to="/solutions" className="hover:text-brand-forest">
                Solutions
              </Link>
              <span>/</span>
              <span className="text-brand-forest">Vektor Production</span>
            </div>
            <h1 className="font-headline text-headline-md sm:text-headline-lg text-brand-ink">
              Production Floor, BOMs &amp; Batch QC
            </h1>
          </div>
          <Link
            to="/workforce"
            className="border-brand-border bg-brand-surface text-brand-ink hover:bg-brand-surface-muted font-label text-label-md self-start rounded-sm border px-4 py-2 whitespace-nowrap sm:self-auto"
          >
            View Workforce Shifts →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          {batches.map((batch) => (
            <div
              key={batch.id}
              className="bg-brand-surface border-brand-border flex flex-col justify-between gap-5 rounded-lg border p-6"
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-mono-sm text-brand-forest inline-flex items-center gap-1.5 font-mono">
                    <Factory className="h-4 w-4" aria-hidden="true" />
                    {batch.batchCode}
                  </span>
                  <span
                    className={`font-label text-label-sm rounded px-2.5 py-0.5 ${
                      batch.status === 'Passed'
                        ? 'bg-success-container text-on-success-container'
                        : batch.status === 'QC Pending'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-brand-surface-sage text-brand-ink border-brand-border border'
                    }`}
                  >
                    {batch.status}
                  </span>
                </div>

                <div>
                  <h2 className="font-headline text-headline-sm text-brand-ink">
                    {batch.recipeName}
                  </h2>
                  <p className="font-body text-body-sm text-brand-ink-muted">{batch.lineName}</p>
                </div>

                <div className="bg-brand-surface-sage border-brand-border text-mono-sm grid grid-cols-2 gap-3 rounded-sm border p-3 font-mono tabular-nums">
                  <div>
                    <span className="text-brand-ink-muted block text-[11px]">TARGET UNITS</span>
                    <span className="text-brand-ink font-semibold">{batch.targetUnits} pcs</span>
                  </div>
                  <div>
                    <span className="text-brand-ink-muted block text-[11px]">YIELD RATE</span>
                    <span className="text-success font-semibold">{batch.yieldPercent}%</span>
                  </div>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <span className="font-label text-label-sm text-brand-ink-muted uppercase">
                    BOM Ingredient Deduction
                  </span>
                  {batch.ingredients.map((ing) => (
                    <label
                      key={ing.name}
                      className="border-brand-border/60 flex cursor-pointer items-center justify-between gap-2 border-b py-1.5"
                    >
                      <span className="font-body text-body-sm text-brand-ink flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={ing.deducted}
                          onChange={() => toggleIngredientDeducted(batch.id, ing.name)}
                          className="text-brand-forest h-4 w-4 rounded focus:ring-0"
                        />
                        <span>{ing.name}</span>
                      </span>
                      <span className="text-mono-sm text-brand-ink-muted shrink-0 font-mono tabular-nums">
                        {ing.qtyRequired}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {batch.status === 'Passed' ? (
                <div className="bg-success-container text-on-success-container font-label text-label-md flex items-center justify-center gap-1.5 rounded-sm py-2.5">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Batch QC Approved</span>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => passBatchQc(batch.id)}
                  className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-md inline-flex w-full items-center justify-center gap-1.5 rounded-sm py-2.5"
                >
                  <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Approve Batch QC</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </SiteLayout>
  );
}

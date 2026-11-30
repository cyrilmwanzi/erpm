import {createFileRoute, Link} from '@tanstack/react-router';
import {
  CheckCircle2,
  Minus,
  PauseCircle,
  Plus,
  ReceiptText,
  Search,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {SiteLayout} from '@/components/SiteLayout';
import {buildRouteHead} from '@/lib/seo';
import type {PosCatalogItem} from '@/lib/types';
import {SEED_SITE_SETTINGS, SEED_SUITE_DATA} from '@/sanity/seed';
import {getSuiteDataFn} from '@/server/cms.functions';

export const Route = createFileRoute('/pos')({
  loader: () => getSuiteDataFn(),
  head: () =>
    buildRouteHead({
      title: 'Scace POS Register — M-Pesa & KRA eTIMS Checkout',
      description:
        'Interactive Scace POS counter terminal with M-Pesa STK Push settlement, held order queues, and KRA eTIMS receipts.',
      path: '/pos',
    }),
  component: PosRegisterPage,
});

interface CartLine {
  item: PosCatalogItem;
  qty: number;
}

function formatKsh(value: number): string {
  return `Ksh ${value.toLocaleString('en-KE')}`;
}

function PosRegisterPage() {
  const loaderData = Route.useLoaderData();
  const settings = loaderData?.settings ?? SEED_SITE_SETTINGS;
  const posCatalog = Array.isArray(loaderData?.suite?.posCatalog)
    ? loaderData.suite.posCatalog
    : SEED_SUITE_DATA.posCatalog;

  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<CartLine[]>(() => {
    const initial: CartLine[] = [];
    if (posCatalog[0]) {
      initial.push({item: posCatalog[0], qty: 2});
    }
    if (posCatalog[2]) {
      initial.push({item: posCatalog[2], qty: 1});
    }
    return initial;
  });
  const [heldOrders, setHeldOrders] = useState<Array<{id: string; lines: CartLine[]}>>([]);
  const [phoneNumber, setPhoneNumber] = useState('0712 409 419');
  const [receiptCode, setReceiptCode] = useState<string | null>(null);

  const categories = ['All', 'Bakery', 'Beverages', 'Groceries', 'Packaging'];

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return posCatalog.filter((item) => {
      const catOk = category === 'All' || item.category === category;
      const qOk = !q || item.name.toLowerCase().includes(q) || item.sku.toLowerCase().includes(q);
      return catOk && qOk;
    });
  }, [category, posCatalog, search]);

  const addToCart = (product: PosCatalogItem) => {
    setReceiptCode(null);
    setCart((prev) => {
      const existing = prev.find((line) => line.item.id === product.id);
      if (existing) {
        return prev.map((line) =>
          line.item.id === product.id ? {...line, qty: line.qty + 1} : line,
        );
      }
      return [...prev, {item: product, qty: 1}];
    });
  };

  const updateQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => (line.item.id === productId ? {...line, qty: line.qty + delta} : line))
        .filter((line) => line.qty > 0),
    );
  };

  const subtotal = cart.reduce((sum, line) => sum + line.item.priceKsh * line.qty, 0);
  const vatIncluded = Math.round(subtotal * (16 / 116));

  const holdCurrentOrder = () => {
    if (cart.length === 0) {
      return;
    }
    setHeldOrders((prev) => [{id: `HOLD-${prev.length + 1}`, lines: cart}, ...prev]);
    setCart([]);
  };

  const resumeHeldOrder = (holdId: string) => {
    const target = heldOrders.find((h) => h.id === holdId);
    if (!target) {
      return;
    }
    setCart(target.lines);
    setHeldOrders((prev) => prev.filter((h) => h.id !== holdId));
  };

  const completeMpesaPayment = () => {
    if (cart.length === 0) {
      return;
    }
    setReceiptCode(`eTIMS-CU-${Math.floor(100000 + Math.random() * 899999)}`);
    setCart([]);
  };

  return (
    <SiteLayout settings={settings} mainClassName="flex-1 bg-brand-surface-sage">
      <div className="mx-auto flex max-w-[1160px] flex-col gap-6 px-4 py-8 sm:px-8 sm:py-10 lg:px-12">
        <div className="border-brand-border flex flex-col justify-between gap-3 border-b pb-4 sm:flex-row sm:items-center">
          <div>
            <div className="text-mono-sm text-brand-ink-muted flex items-center gap-2 font-mono">
              <Link to="/solutions" className="hover:text-brand-forest">
                Solutions
              </Link>
              <span>/</span>
              <span className="text-brand-forest">Scace POS · Westlands Counter 1</span>
            </div>
            <h1 className="font-headline text-headline-md sm:text-headline-lg text-brand-ink">
              Counter Checkout &amp; M-Pesa STK Push
            </h1>
          </div>

          {heldOrders.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {heldOrders.map((held) => (
                <button
                  key={held.id}
                  type="button"
                  onClick={() => resumeHeldOrder(held.id)}
                  className="bg-brand-surface border-brand-border text-mono-sm text-brand-forest hover:bg-brand-surface-muted rounded-sm border px-3 py-1.5 font-mono"
                >
                  Resume {held.id} ({held.lines.length})
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Product Catalog */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1">
                <Search
                  className="text-brand-ink-muted absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Scan barcode or search SKU..."
                  aria-label="Search POS catalog"
                  className="border-brand-border bg-brand-surface font-body text-body-sm text-brand-ink focus:border-brand-forest w-full rounded-sm border py-2 pr-3 pl-9 focus:ring-0"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`font-label text-label-sm rounded-sm px-3 py-2 whitespace-nowrap ${
                      category === cat
                        ? 'bg-brand-forest text-brand-surface'
                        : 'bg-brand-surface border-brand-border text-brand-ink-muted hover:text-brand-ink border'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {filteredCatalog.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  aria-label={`Add ${product.name} (${formatKsh(product.priceKsh)}) to ticket`}
                  onClick={() => addToCart(product)}
                  className="bg-brand-surface border-brand-border hover:border-brand-forest flex flex-col justify-between gap-3 rounded-lg border p-4 text-left transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-label-sm text-brand-ink-muted font-mono">
                        {product.sku} · {product.category}
                      </span>
                      <h2 className="font-title text-title-md text-brand-ink mt-0.5">
                        {product.name}
                      </h2>
                    </div>
                  </div>
                  <div className="border-brand-border/60 text-mono-sm flex items-center justify-between border-t pt-2 font-mono tabular-nums">
                    <span className="text-brand-forest font-semibold">
                      {formatKsh(product.priceKsh)}
                    </span>
                    <span className="text-brand-ink-muted">{product.stockQty} in stock</span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Right Cart & M-Pesa Payment Panel */}
          <div className="bg-brand-surface border-brand-border flex flex-col gap-5 rounded-lg border p-5 sm:p-6 lg:col-span-5">
            <div className="border-brand-border flex items-center justify-between border-b pb-3">
              <h2 className="font-headline text-headline-sm text-brand-ink">Active Ticket</h2>
              <button
                type="button"
                onClick={holdCurrentOrder}
                disabled={cart.length === 0}
                className="border-brand-border text-brand-ink hover:bg-brand-surface-sage font-label text-label-sm inline-flex items-center gap-1.5 rounded-sm border px-3 py-1.5 disabled:opacity-40"
              >
                <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Hold Order</span>
              </button>
            </div>

            {receiptCode && (
              <output className="border-success bg-success-container text-on-success-container flex flex-col gap-1 rounded-sm border p-4">
                <div className="font-label text-label-md flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>M-Pesa STK Settled &amp; KRA eTIMS Signed</span>
                </div>
                <span className="text-mono-sm font-mono tabular-nums">
                  Fiscal Receipt: {receiptCode}
                </span>
              </output>
            )}

            {cart.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-8 text-center">
                <ReceiptText className="text-brand-ink-muted h-7 w-7" aria-hidden="true" />
                <p className="font-body text-body-sm text-brand-ink-muted">
                  Select products on the left to start a counter ticket.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {cart.map((line) => (
                  <div
                    key={line.item.id}
                    className="border-brand-border/60 flex items-center justify-between gap-3 border-b py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-label text-label-md text-brand-ink truncate">
                        {line.item.name}
                      </p>
                      <span className="text-mono-sm text-brand-ink-muted font-mono tabular-nums">
                        {formatKsh(line.item.priceKsh)} each
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`Decrease ${line.item.name}`}
                        onClick={() => updateQty(line.item.id, -1)}
                        className="border-brand-border hover:bg-brand-surface-sage flex h-7 w-7 items-center justify-center rounded-xs border"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="text-mono-sm w-7 text-center font-mono tabular-nums">
                        {line.qty}
                      </span>
                      <button
                        type="button"
                        aria-label={`Increase ${line.item.name}`}
                        onClick={() => updateQty(line.item.id, 1)}
                        className="border-brand-border hover:bg-brand-surface-sage flex h-7 w-7 items-center justify-center rounded-xs border"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${line.item.name}`}
                        onClick={() => updateQty(line.item.id, -line.qty)}
                        className="text-brand-ink-muted flex h-7 w-7 items-center justify-center rounded-xs hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="bg-brand-surface-sage text-mono-sm flex flex-col gap-2 rounded-md p-4 font-mono tabular-nums">
              <div className="text-brand-ink-muted flex justify-between">
                <span>16% VAT (Inclusive)</span>
                <span>{formatKsh(vatIncluded)}</span>
              </div>
              <div className="font-headline text-headline-sm text-brand-ink border-brand-border flex justify-between border-t pt-1">
                <span>Total Due</span>
                <span>{formatKsh(subtotal)}</span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="mpesaPhone" className="font-label text-label-sm text-brand-ink">
                Customer M-Pesa Phone
              </label>
              <div className="flex gap-2">
                <input
                  id="mpesaPhone"
                  type="tel"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="border-brand-border bg-brand-surface text-mono-sm text-brand-ink focus:border-brand-forest flex-1 rounded-sm border px-3 py-2 font-mono focus:ring-0"
                />
                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={completeMpesaPayment}
                  className="bg-brand-forest text-brand-surface hover:bg-brand-forest-hover font-label text-label-md inline-flex items-center gap-1.5 rounded-sm px-4 py-2 whitespace-nowrap disabled:opacity-40"
                >
                  <Smartphone className="text-brand-lime h-4 w-4" aria-hidden="true" />
                  <span>Send STK Push</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </SiteLayout>
  );
}

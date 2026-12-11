import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronsUpDown, Search } from 'lucide-react';
import { cn, formatKsh } from '@/src/lib/utils';
import type { Product } from '@/src/types/pos';

interface PreorderItemComboboxProps {
  id?: string;
  value: string;
  selectedProductId?: string | null;
  products: Product[];
  onChangeName: (name: string) => void;
  onSelectProduct: (product: Product) => void;
  placeholder?: string;
  required?: boolean;
  className?: string;
}

export function PreorderItemCombobox({
  id,
  value,
  selectedProductId,
  products,
  onChangeName,
  onSelectProduct,
  placeholder = 'Search catalog or type custom item...',
  required = false,
  className,
}: PreorderItemComboboxProps) {
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [filterActive, setFilterActive] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(0);

  useEffect(() => {
    if (!open) return undefined;
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
        setFilterActive(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [open]);

  const filteredProducts = useMemo(() => {
    const q = filterActive ? value.trim().toLowerCase() : '';
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q),
    );
  }, [products, value, filterActive]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [filteredProducts.length, open]);

  const trimmedValue = value.trim();
  const exactMatch = products.some(
    (p) => p.name.toLowerCase() === trimmedValue.toLowerCase(),
  );

  const handleSelect = (product: Product) => {
    onSelectProduct(product);
    setOpen(false);
    setFilterActive(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (filteredProducts.length > 0) {
        setHighlightedIndex((prev) => (prev + 1) % filteredProducts.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      if (filteredProducts.length > 0) {
        setHighlightedIndex(
          (prev) => (prev - 1 + filteredProducts.length) % filteredProducts.length,
        );
      }
    } else if (e.key === 'Enter' && open) {
      if (filteredProducts[highlightedIndex] && filterActive) {
        e.preventDefault();
        handleSelect(filteredProducts[highlightedIndex]);
      } else {
        setOpen(false);
        setFilterActive(false);
      }
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
      setFilterActive(false);
    }
  };

  return (
    <div ref={containerRef} className={cn('relative', className)}>
      <Search
        className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
        aria-hidden="true"
      />
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-controls={open ? listboxId : undefined}
        value={value}
        required={required}
        placeholder={placeholder}
        onFocus={() => {
          setOpen(true);
          if (!trimmedValue || selectedProductId) {
            setFilterActive(false);
          }
        }}
        onChange={(e) => {
          onChangeName(e.target.value);
          setFilterActive(true);
          setOpen(true);
        }}
        onKeyDown={handleKeyDown}
        className="flex h-8 w-full rounded border border-input bg-card pl-8 pr-7 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      <button
        type="button"
        aria-label="Toggle item catalog"
        tabIndex={-1}
        onClick={() => {
          setOpen((prev) => {
            const next = !prev;
            if (next) setFilterActive(false);
            return next;
          });
        }}
        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
      >
        <ChevronsUpDown className="w-3.5 h-3.5" aria-hidden="true" />
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Preorder catalog items"
          className="absolute left-0 right-0 top-full z-50 mt-1 rounded-md border border-border bg-card shadow-lg overflow-hidden"
        >
          <ul className="max-h-52 overflow-y-auto p-1 divide-y divide-border/40">
            {filteredProducts.length === 0 ? (
              <li className="px-2.5 py-2 text-[11px] text-muted-foreground">
                No catalog products match{trimmedValue ? ` "${trimmedValue}"` : ''}.
              </li>
            ) : (
              filteredProducts.map((product, idx) => {
                const isSelected = selectedProductId === product.id;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <li key={product.id} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => handleSelect(product)}
                      className={cn(
                        'w-full px-2.5 py-2 rounded-sm flex items-center justify-between gap-2 text-left transition-colors cursor-pointer',
                        isHighlighted ? 'bg-surface-low' : 'hover:bg-surface-low',
                      )}
                    >
                      <div className="min-w-0 flex items-center gap-2">
                        <Check
                          className={cn(
                            'w-3.5 h-3.5 shrink-0',
                            isSelected ? 'text-primary opacity-100' : 'opacity-0',
                          )}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-foreground truncate">
                            {product.name}
                          </p>
                          <p className="font-mono-tabular text-[10px] text-muted-foreground truncate">
                            {product.sku} · {product.category} ·{' '}
                            {product.isService ? 'Service' : `${product.stockCount} in stock`}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-foreground tabular-nums shrink-0">
                        {formatKsh(product.unitPrice)}
                      </span>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
          {trimmedValue.length > 0 && !exactMatch && (
            <div className="border-t border-border bg-surface-low px-2.5 py-1.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  setFilterActive(false);
                }}
                className="text-[11px] font-medium text-primary hover:underline cursor-pointer truncate"
              >
                Use custom item &ldquo;{trimmedValue}&rdquo;
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

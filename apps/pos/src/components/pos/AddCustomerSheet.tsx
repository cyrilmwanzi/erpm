import { useEffect, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Label } from '@/src/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/src/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/src/components/ui/sheet';
import { cn } from '@/src/lib/utils';
import type { NewCustomerRequest } from '@/src/types/pos';

interface AddCustomerSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  nextAccountSeq: number;
  onSubmit: (req: NewCustomerRequest) => Promise<void>;
}

export function AddCustomerSheet({
  open,
  onOpenChange,
  nextAccountSeq,
  onSubmit,
}: AddCustomerSheetProps) {
  const [accountType, setAccountType] = useState<'Retail' | 'Corporate'>('Corporate');
  const [accountId, setAccountId] = useState(`CUST-${129 + nextAccountSeq}`);
  const [name, setName] = useState('Savanna Logistics Ltd');
  const [phone, setPhone] = useState('+254 718 442 019');
  const [email, setEmail] = useState('accounts@savanna.co.ke');
  const [priceTier, setPriceTier] = useState('Corporate');
  const [creditLimit, setCreditLimit] = useState('50000');
  const [taxId, setTaxId] = useState('P051482910K');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setAccountId(`CUST-${129 + nextAccountSeq}`);
      setError('');
    }
  }, [open, nextAccountSeq]);

  const handleAccountTypeChange = (nextType: 'Retail' | 'Corporate') => {
    setAccountType(nextType);
    if (nextType === 'Retail') {
      setPriceTier('Standard');
      setCreditLimit('0');
    } else {
      setPriceTier('Corporate');
      setCreditLimit('50000');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Customer or company name is required.');
      return;
    }
    const parsedLimit = Number.parseFloat(creditLimit.replace(/[^0-9.]/g, '')) || 0;
    setSubmitting(true);
    try {
      await onSubmit({
        accountId,
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim(),
        accountType,
        priceTier,
        creditLimit: parsedLimit,
        taxId: taxId.trim(),
      });
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save customer');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[480px]">
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <SheetHeader>
            <SheetTitle>Add Customer</SheetTitle>
            <SheetDescription>
              Create a new retail or corporate account on Scace POS
            </SheetDescription>
          </SheetHeader>

          <form
            id="add-customer-form"
            onSubmit={handleSubmit}
            className="flex-1 overflow-y-auto p-6 flex flex-col gap-4"
          >
            <div>
              <Label className="block text-xs text-muted-foreground mb-2">Account Type</Label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleAccountTypeChange('Retail')}
                  className={cn(
                    'flex items-center gap-2 p-2.5 rounded border text-left text-xs font-medium cursor-pointer transition-colors',
                    accountType === 'Retail'
                      ? 'border-primary bg-surface-low text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span
                    className={cn(
                      'w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0',
                      accountType === 'Retail' ? 'border-primary' : 'border-muted-foreground',
                    )}
                  >
                    {accountType === 'Retail' && <span className="w-2 h-2 rounded-full bg-primary" />}
                  </span>
                  <span>Retail / Walk-in</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAccountTypeChange('Corporate')}
                  className={cn(
                    'flex items-center gap-2 p-2.5 rounded border text-left text-xs font-medium cursor-pointer transition-colors',
                    accountType === 'Corporate'
                      ? 'border-primary bg-surface-low text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span
                    className={cn(
                      'w-3.5 h-3.5 rounded-full border flex items-center justify-center shrink-0',
                      accountType === 'Corporate' ? 'border-primary' : 'border-muted-foreground',
                    )}
                  >
                    {accountType === 'Corporate' && <span className="w-2 h-2 rounded-full bg-primary" />}
                  </span>
                  <span>Corporate / Credit</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-1 space-y-1">
                <Label htmlFor="cust-id" className="text-xs text-muted-foreground">
                  Account ID
                </Label>
                <Input
                  id="cust-id"
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                  className="h-8 text-xs font-mono-tabular"
                  required
                />
              </div>
              <div className="col-span-2 space-y-1">
                <Label htmlFor="cust-name" className="text-xs text-muted-foreground">
                  Customer / Company Name
                </Label>
                <Input
                  id="cust-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Enter customer or business name"
                  className="h-8 text-xs"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="cust-phone" className="text-xs text-muted-foreground">
                  M-Pesa / Phone Number
                </Label>
                <Input
                  id="cust-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-8 text-xs font-mono-tabular tabular-nums"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="cust-email" className="text-xs text-muted-foreground">
                  Receipt Email
                </Label>
                <Input
                  id="cust-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-8 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-xs text-muted-foreground">Price Tier</Label>
                <Select value={priceTier} onValueChange={setPriceTier}>
                  <SelectTrigger className="h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Corporate">Corporate Tier</SelectItem>
                    <SelectItem value="Enterprise">Enterprise Tier</SelectItem>
                    <SelectItem value="Standard">Standard Retail</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="cust-limit" className="text-xs text-muted-foreground">
                  Credit Limit (Ksh)
                </Label>
                <Input
                  id="cust-limit"
                  type="number"
                  min={0}
                  step="100"
                  value={creditLimit}
                  onChange={(e) => setCreditLimit(e.target.value)}
                  className="h-8 text-xs font-mono-tabular tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="cust-tax" className="text-xs text-muted-foreground">
                KRA PIN / Tax ID (Optional)
              </Label>
              <Input
                id="cust-tax"
                value={taxId}
                onChange={(e) => setTaxId(e.target.value)}
                className="h-8 text-xs font-mono-tabular"
              />
            </div>

            {error && (
              <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded px-3 py-2">
                {error}
              </p>
            )}
          </form>
        </div>

        <SheetFooter>
          <Button type="button" variant="outline" size="sm" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="add-customer-form" size="sm" disabled={submitting}>
            <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{submitting ? 'Saving...' : 'Save Customer'}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

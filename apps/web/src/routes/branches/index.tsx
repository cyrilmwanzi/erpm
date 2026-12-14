import { createFileRoute, Link } from '@tanstack/react-router';
import { Building2, MapPin, Plus } from 'lucide-react';
import * as React from 'react';
import { StatusBadge } from '@/components/erp/StatusBadge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { useWorkspace } from '@/lib/store';
import type { BranchType } from '@/types/erp';

export const Route = createFileRoute('/branches/')({
  component: BranchesPage,
});

function BranchesPage() {
  const { state, dispatch } = useWorkspace();
  const [sheetOpen, setSheetOpen] = React.useState(false);

  const [code, setCode] = React.useState('');
  const [name, setName] = React.useState('');
  const [type, setType] = React.useState<BranchType>('Retail');
  const [city, setCity] = React.useState('');
  const [stateCode, setStateCode] = React.useState('');
  const [address, setAddress] = React.useState('');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    dispatch({
      type: 'CREATE_BRANCH',
      branch: {
        id: code.trim().toUpperCase(),
        name: name.trim(),
        type,
        city: city.trim() || 'Boston',
        state: stateCode.trim().toUpperCase() || 'MA',
        address: address.trim() || '120 Newbury St',
        managerId: state.staff[0]?.id ?? 'STF-001',
        capacityUsed: 0,
        capacityTotal: type === 'Hub' ? 8000 : 1800,
        status: 'Operational',
        zones: [
          {
            id: `ZN-${Date.now()}`,
            code: 'ZONE-01',
            name: 'Primary Stock Zone',
            temperature: '20°C',
            racks: 16,
            utilizationPct: 0,
          },
        ],
      },
    });
    setSheetOpen(false);
    setCode('');
    setName('');
    setCity('');
    setStateCode('');
    setAddress('');
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Branches & Locations</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Distribution hubs, flagship retail stores, and warehouse racking zones
          </p>
        </div>
        <Button
          size="sm"
          className="rounded-[4px] h-8 gap-1.5 text-xs"
          onClick={() => setSheetOpen(true)}
        >
          <Plus className="size-3.5" />
          <span>Add Branch</span>
        </Button>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {state.branches.map((branch) => {
          const pct = Math.round((branch.capacityUsed / branch.capacityTotal) * 100);
          return (
            <Link
              key={branch.id}
              to="/branches/$branchId"
              params={{ branchId: branch.id }}
              className="bg-card border border-border rounded-[6px] p-4 flex flex-col justify-between gap-3 hover:border-border-strong transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-primary font-semibold">
                      {branch.id}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-[3px] bg-surface-elevated border border-border text-[10px] font-medium">
                      {branch.type}
                    </span>
                  </div>
                  <h3 className="text-sm font-semibold mt-1 flex items-center gap-1.5">
                    <Building2 className="size-3.5 text-muted-foreground shrink-0" />
                    {branch.name}
                  </h3>
                </div>
                <StatusBadge label={branch.status} />
              </div>

              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                <MapPin className="size-3.5 shrink-0" />
                <span className="truncate">
                  {branch.address}, {branch.city}, {branch.state}
                </span>
              </div>

              <div className="space-y-1.5 pt-2 border-t border-border">
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted-foreground">Capacity Utilization</span>
                  <span className="font-mono tabular-nums font-medium">
                    {branch.capacityUsed.toLocaleString()} / {branch.capacityTotal.toLocaleString()}{' '}
                    ({pct}%)
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-[2px] bg-surface-elevated overflow-hidden">
                  <div className="h-full bg-primary rounded-[2px]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            </Link>
          );
        })}
      </section>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Create Branch Sheet</SheetTitle>
            <SheetDescription>Register a new distribution hub or storefront.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleCreate} className="flex flex-col gap-4 px-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Branch Code *</Label>
                <Input
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="BR-BOS-08"
                  className="h-9 rounded-[4px] font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Facility Type</Label>
                <Select value={type} onValueChange={(v) => v && setType(v as BranchType)}>
                  <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Hub">Hub</SelectItem>
                    <SelectItem value="Flagship">Flagship</SelectItem>
                    <SelectItem value="Retail">Retail</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Location Name *</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Back Bay Retail Studio"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">City</Label>
                <Input
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">State</Label>
                <Input
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  className="h-9 rounded-[4px] text-xs"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Street Address</Label>
              <Input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Create Branch</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}

import { createFileRoute, Link } from '@tanstack/react-router';
import { BadgeCheck, CalendarDays, CheckSquare, Clock, Plus, Search } from 'lucide-react';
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useWorkspace } from '@/lib/store';

export const Route = createFileRoute('/staff/')({
  component: StaffDirectoryPage,
});

export function WorkforceSubNav({ active }: { active: 'staff' | 'shifts' | 'tasks' | 'calendar' }) {
  const items = [
    { id: 'staff', to: '/staff', label: 'Staff Directory', icon: BadgeCheck },
    { id: 'shifts', to: '/shifts', label: 'Shift Schedule', icon: Clock },
    { id: 'tasks', to: '/tasks', label: 'Task Management', icon: CheckSquare },
    { id: 'calendar', to: '/calendar', label: 'Operations Calendar', icon: CalendarDays },
  ] as const;

  return (
    <nav
      aria-label="Workforce views"
      className="flex items-center gap-1 overflow-x-auto border-b border-border pb-2.5"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const isCurrent = item.id === active;
        return (
          <Link
            key={item.id}
            to={item.to}
            className={
              isCurrent
                ? 'inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-[4px] bg-card border border-border text-primary text-xs font-semibold'
                : 'inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-transparent text-muted-foreground hover:bg-card hover:text-foreground text-xs font-medium transition-colors'
            }
          >
            <Icon className="size-3.5" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function StaffDirectoryPage() {
  const { state, dispatch } = useWorkspace();
  const [query, setQuery] = React.useState('');
  const [sheetOpen, setSheetOpen] = React.useState(false);

  const [name, setName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [role, setRole] = React.useState('Inventory Specialist');
  const [branchId, setBranchId] = React.useState('BR-EWR-01');
  const [department, setDepartment] = React.useState('Hub Logistics');

  const scoped = state.staff.filter((m) => {
    if (state.activeBranchId !== 'ALL' && m.branchId !== state.activeBranchId) return false;
    return `${m.id} ${m.name} ${m.role} ${m.email}`
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  });

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return;
    const parts = name.trim().split(/\s+/);
    const initials = parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? '')
      .join('');
    dispatch({
      type: 'INVITE_STAFF',
      member: {
        id: `STF-0${Math.floor(50 + Math.random() * 49)}`,
        name: name.trim(),
        initials: initials || 'SC',
        email: email.trim(),
        role,
        branchId,
        department,
        status: 'Invited',
        avatarColor: '#5E6AD2',
        phone: '+1 (973) 555-0188',
        permissions: [
          { module: 'Inventory & Valuation', view: true, edit: true, approve: false },
          { module: 'Purchase Orders', view: true, edit: false, approve: false },
          { module: 'Stock Transfers', view: true, edit: true, approve: false },
          { module: 'Staff & Roles', view: false, edit: false, approve: false },
        ],
        recentActivity: [
          {
            id: `ACT-${Date.now()}`,
            action: 'Workspace invite dispatched',
            timestamp: 'Just now',
            ip: '10.42.18.9',
          },
        ],
      },
    });
    setSheetOpen(false);
    setName('');
    setEmail('');
  };

  return (
    <div className="flex flex-col gap-5">
      <WorkforceSubNav active="staff" />

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-headline text-2xl font-bold tracking-tight">Staff & Roles</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Branch operators, warehouse managers, and role-based permission assignments
          </p>
        </div>
        <Button
          size="sm"
          className="rounded-[4px] h-8 gap-1.5 text-xs"
          onClick={() => setSheetOpen(true)}
        >
          <Plus className="size-3.5" />
          <span>Invite Staff</span>
        </Button>
      </div>

      <section className="bg-card border border-border rounded-[6px] overflow-hidden">
        <div className="p-3.5 border-b border-border flex items-center justify-between gap-3">
          <div className="relative w-full sm:w-72">
            <Search className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search staff ID, name, role..."
              className="pl-8 h-8 text-xs rounded-[4px]"
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-surface-subtle">
              <TableHead className="text-[11px] uppercase">Member</TableHead>
              <TableHead className="text-[11px] uppercase">Staff ID</TableHead>
              <TableHead className="text-[11px] uppercase">Role</TableHead>
              <TableHead className="text-[11px] uppercase">Department</TableHead>
              <TableHead className="text-[11px] uppercase">Branch</TableHead>
              <TableHead className="text-[11px] uppercase">Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {scoped.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <Link
                    to="/staff/$staffId"
                    params={{ staffId: m.id }}
                    className="flex items-center gap-2.5 hover:text-primary"
                  >
                    <div
                      className="size-7 rounded-full text-white flex items-center justify-center text-[11px] font-semibold shrink-0"
                      style={{ backgroundColor: m.avatarColor }}
                    >
                      {m.initials}
                    </div>
                    <div>
                      <div className="text-xs font-semibold">{m.name}</div>
                      <div className="text-[11px] text-muted-foreground">{m.email}</div>
                    </div>
                  </Link>
                </TableCell>
                <TableCell className="font-mono text-xs">
                  <Link
                    to="/staff/$staffId"
                    params={{ staffId: m.id }}
                    className="text-primary hover:underline"
                  >
                    {m.id}
                  </Link>
                </TableCell>
                <TableCell className="text-xs font-medium">{m.role}</TableCell>
                <TableCell className="text-xs text-muted-foreground">{m.department}</TableCell>
                <TableCell className="font-mono text-xs">{m.branchId}</TableCell>
                <TableCell>
                  <StatusBadge label={m.status} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="sm:max-w-md">
          <SheetHeader>
            <SheetTitle className="font-headline">Invite Staff Sheet</SheetTitle>
            <SheetDescription>Provision workspace access for a team member.</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleInvite} className="flex flex-col gap-4 px-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs">Full Name *</Label>
              <Input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jordan Blake"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Work Email *</Label>
              <Input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="jordan.blake@scace.io"
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Role</Label>
              <Select value={role} onValueChange={(v) => v && setRole(v)}>
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Operations Lead">Operations Lead</SelectItem>
                  <SelectItem value="Warehouse Manager">Warehouse Manager</SelectItem>
                  <SelectItem value="Inventory Specialist">Inventory Specialist</SelectItem>
                  <SelectItem value="Fulfillment Lead">Fulfillment Lead</SelectItem>
                  <SelectItem value="Procurement Analyst">Procurement Analyst</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Home Branch</Label>
              <Select value={branchId} onValueChange={(v) => v && setBranchId(v)}>
                <SelectTrigger className="h-9 rounded-[4px] text-xs w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {state.branches.map((b) => (
                    <SelectItem key={b.id} value={b.id}>
                      {b.id} — {b.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Department</Label>
              <Input
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="h-9 rounded-[4px] text-xs"
              />
            </div>
            <SheetFooter className="px-0 pt-2">
              <Button type="button" variant="outline" onClick={() => setSheetOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">Send Invite</Button>
            </SheetFooter>
          </form>
        </SheetContent>
      </Sheet>
    </div>
  );
}

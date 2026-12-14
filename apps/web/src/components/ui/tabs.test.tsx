import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TabBadge, Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';

describe('Tabs UI component', () => {
  it('renders line variant tabs with active attributes and switches panels', () => {
    render(
      <Tabs defaultValue="overview">
        <TabsList variant="line">
          <TabsTrigger value="overview">
            Overview <TabBadge>1</TabBadge>
          </TabsTrigger>
          <TabsTrigger value="pricing">
            Pricing <TabBadge>3</TabBadge>
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview">Overview panel</TabsContent>
        <TabsContent value="pricing">Pricing panel</TabsContent>
      </Tabs>,
    );

    const root = screen.getByRole('tablist').closest('[data-slot="tabs"]');
    expect(root?.className).toContain('flex-col');

    const list = screen.getByRole('tablist');
    expect(list.getAttribute('data-variant')).toBe('line');

    const overviewTab = screen.getByRole('tab', { name: /Overview/i });
    const pricingTab = screen.getByRole('tab', { name: /Pricing/i });

    expect(overviewTab.getAttribute('aria-selected')).toBe('true');
    expect(pricingTab.getAttribute('aria-selected')).toBe('false');
    expect(screen.getByText('Overview panel')).toBeTruthy();

    fireEvent.click(pricingTab);

    expect(pricingTab.getAttribute('aria-selected')).toBe('true');
    expect(overviewTab.getAttribute('aria-selected')).toBe('false');
    expect(screen.getByText('Pricing panel')).toBeTruthy();
  });

  it('renders default segmented variant tabs cleanly', () => {
    render(
      <Tabs defaultValue="all">
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="pending">Pending</TabsTrigger>
        </TabsList>
        <TabsContent value="all">All items</TabsContent>
        <TabsContent value="pending">Pending items</TabsContent>
      </Tabs>,
    );

    const list = screen.getByRole('tablist');
    expect(list.getAttribute('data-variant')).toBe('default');
    expect(screen.getByRole('tab', { name: 'All' }).getAttribute('aria-selected')).toBe('true');
  });
});

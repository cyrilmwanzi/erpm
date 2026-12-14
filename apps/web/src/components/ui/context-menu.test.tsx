import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from './context-menu';

describe('ContextMenu UI component', () => {
  it('opens on right click with labels and triggers menu item action', () => {
    const onInspect = vi.fn();
    render(
      <ContextMenu>
        <ContextMenuTrigger render={<button type="button">Calendar Cell</button>} />
        <ContextMenuContent>
          <ContextMenuGroup>
            <ContextMenuLabel>Dec 12, 2026</ContextMenuLabel>
          </ContextMenuGroup>
          <ContextMenuSeparator />
          <ContextMenuItem onClick={onInspect}>Inspect Event</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>,
    );

    const trigger = screen.getByRole('button', { name: 'Calendar Cell' });
    fireEvent.contextMenu(trigger);

    expect(screen.getByText('Dec 12, 2026')).toBeTruthy();
    const item = screen.getByText('Inspect Event');
    fireEvent.click(item);
    expect(onInspect).toHaveBeenCalledTimes(1);
  });

  it('supports standalone ContextMenuLabel outside ContextMenuGroup without throwing', () => {
    render(
      <ContextMenu>
        <ContextMenuTrigger render={<button type="button">Day Tile</button>} />
        <ContextMenuContent>
          <ContextMenuLabel>Standalone Header</ContextMenuLabel>
          <ContextMenuItem>Schedule Event</ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>,
    );

    fireEvent.contextMenu(screen.getByRole('button', { name: 'Day Tile' }));
    expect(screen.getByText('Standalone Header')).toBeTruthy();
  });
});

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from '@/components/erp/StatusBadge';

describe('StatusBadge', () => {
  it('renders semantic status text cleanly', () => {
    render(<StatusBadge label="In Transit" />);
    expect(screen.getByText('In Transit')).toBeInTheDocument();
  });

  it('supports hiding the status indicator dot', () => {
    const { container } = render(<StatusBadge label="Completed" showDot={false} />);
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(container.querySelectorAll('span.rounded-full')).toHaveLength(0);
  });
});

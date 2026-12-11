import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { SentryErrorFallback } from '@/src/components/pos/SentryErrorFallback';
import { capturePosException, initSentry, isSentryEnabled } from '@/src/lib/sentry';

describe('Sentry error tracking & fallback', () => {
  it('disables Sentry cleanly when VITE_SENTRY_DSN is not configured', () => {
    const enabled = initSentry();
    expect(enabled).toBe(false);
    expect(isSentryEnabled()).toBe(false);
    expect(() =>
      capturePosException(new Error('Test offline error'), {
        area: 'unit-test',
        extra: { managerPin: '999999' },
      }),
    ).not.toThrow();
  });

  it('renders SentryErrorFallback and invokes resetError on resume', () => {
    const onReset = vi.fn();
    render(<SentryErrorFallback error={new Error('Render crash')} resetError={onReset} />);

    expect(screen.getByText(/display session interrupted/i)).toBeInTheDocument();
    expect(screen.getByText('Render crash')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /resume terminal/i }));
    expect(onReset).toHaveBeenCalledTimes(1);
  });
});

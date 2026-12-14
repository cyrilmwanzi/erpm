import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DatePicker, parseIsoDate } from './date-picker';

describe('DatePicker UI component', () => {
  it('parses YYYY-MM-DD dates in local time without shifting days', () => {
    const parsed = parseIsoDate('2026-12-21');
    expect(parsed).toBeDefined();
    expect(parsed?.getFullYear()).toBe(2026);
    expect(parsed?.getMonth()).toBe(11);
    expect(parsed?.getDate()).toBe(21);
    expect(parseIsoDate('invalid')).toBeUndefined();
  });

  it('displays formatted date and updates value when a calendar day is selected', () => {
    const onChange = vi.fn();
    render(<DatePicker value="2026-12-21" onChange={onChange} ariaLabel="Event date" />);

    const trigger = screen.getByRole('button', { name: 'Event date' });
    expect(trigger.textContent).toContain('Dec 21, 2026');

    fireEvent.click(trigger);

    const day18 = screen.getByRole('button', { name: /December 18th, 2026/i });
    fireEvent.click(day18);

    expect(onChange).toHaveBeenCalledWith('2026-12-18');
  });
});

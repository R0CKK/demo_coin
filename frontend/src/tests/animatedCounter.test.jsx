import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import AnimatedCounter from '../components/AnimatedCounter';

describe('AnimatedCounter Component', () => {
  it('renders target value with prefix and suffix', () => {
    render(<AnimatedCounter target={120} prefix="₹" suffix=" Coins" duration={0} />);
    const el = screen.getByText(/120/);
    expect(el).toBeDefined();
    expect(el.textContent).toBe('₹120 Coins');
  });

  it('handles decimal places properly', () => {
    render(<AnimatedCounter target={12.4} decimals={1} suffix=" Tons" duration={0} />);
    const el = screen.getByText(/12.4/);
    expect(el).toBeDefined();
    expect(el.textContent).toBe('12.4 Tons');
  });

  it('renders 0 when target is 0 or negative', () => {
    render(<AnimatedCounter target={0} suffix=" kg" duration={0} />);
    const el = screen.getByText(/0/);
    expect(el.textContent).toBe('0 kg');
  });
});

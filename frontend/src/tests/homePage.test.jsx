import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import TopographicContours from '../components/TopographicContours';

describe('Minimal Editorial Landing Page & Topographic Specimen', () => {
  it('renders interactive topographic contour specimen with accessible motion pause toggle', () => {
    render(<TopographicContours />);

    expect(screen.getByText(/MH-NGP-712-44A/i)).toBeDefined();
    expect(screen.getByText(/12\.00 tCO₂e\/yr/i)).toBeDefined();

    const toggleBtn = screen.getByRole('button', { name: /Pause contours/i });
    fireEvent.click(toggleBtn);
    expect(screen.getByRole('button', { name: /Animate contours/i })).toBeDefined();
  });

  it('uses exactly one h1 heading and semantic sections without hackathon badge on /', () => {
    const homeSrc = fs.readFileSync(path.resolve(__dirname, '../app/page.js'), 'utf-8');
    expect((homeSrc.match(/<h1\b/g) || []).length).toBe(1);
    expect(homeSrc).not.toContain('Hack for Viksit Bharat');
    expect(homeSrc).not.toContain('/banner.png');
  });
});

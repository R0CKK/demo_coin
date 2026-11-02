import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen, act } from '@testing-library/react';
import ToastProvider, { showToast } from '../components/Toast';

describe('Toast Notification System', () => {
  it('renders children properly', () => {
    render(
      <ToastProvider>
        <div>App Content</div>
      </ToastProvider>
    );
    expect(screen.getByText('App Content')).toBeDefined();
  });

  it('displays a toast when showToast is called', () => {
    render(
      <ToastProvider>
        <div>Dashboard</div>
      </ToastProvider>
    );

    act(() => {
      showToast('Asset verified successfully!', 'success');
    });

    const toastElement = screen.getByText('Asset verified successfully!');
    expect(toastElement).toBeDefined();
  });
});

'use client';

import { useState, useEffect, useCallback } from 'react';

// Clean SVG icon components instead of emojis
const CheckIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 6L9 17l-5-5"/>
  </svg>
);

const ErrorIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <line x1="15" y1="9" x2="9" y2="15"/>
    <line x1="9" y1="9" x2="15" y2="15"/>
  </svg>
);

const InfoIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="10"/>
    <line x1="12" y1="16" x2="12" y2="12"/>
    <line x1="12" y1="8" x2="12.01" y2="8"/>
  </svg>
);

const WarningIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
    <line x1="12" y1="9" x2="12" y2="13"/>
    <line x1="12" y1="17" x2="12.01" y2="17"/>
  </svg>
);

const VARIANTS = {
  success: {
    icon: <CheckIcon />,
    bg: '#e8f5e9',
    border: '#4caf50',
    color: '#1b5e20',
    badge: 'Success'
  },
  error: {
    icon: <ErrorIcon />,
    bg: '#ffebee',
    border: '#f44336',
    color: '#b71c1c',
    badge: 'Error'
  },
  info: {
    icon: <InfoIcon />,
    bg: '#e3f2fd',
    border: '#2196f3',
    color: '#0d47a1',
    badge: 'Notice'
  },
  warning: {
    icon: <WarningIcon />,
    bg: '#fff3e0',
    border: '#ff9800',
    color: '#e65100',
    badge: 'Alert'
  }
};

export function showToast(message, variant = 'success', duration = 4500) {
  if (typeof window !== 'undefined') {
    // Asynchronous dispatch via setTimeout to prevent "Cannot update during render" React warnings
    setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent('carbonCoinToast', {
          detail: { message, variant, duration }
        })
      );
    }, 0);
  }
}

export default function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const addToast = useCallback((message, variant = 'success', duration = 4500) => {
    const id = Date.now() + Math.random().toString(36).substring(2, 7);
    setToasts((prev) => [...prev, { id, message, variant }]);

    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  useEffect(() => {
    const handleCustomToast = (e) => {
      if (e.detail) {
        addToast(e.detail.message, e.detail.variant, e.detail.duration);
      }
    };
    window.addEventListener('carbonCoinToast', handleCustomToast);

    return () => {
      window.removeEventListener('carbonCoinToast', handleCustomToast);
    };
  }, [addToast]);

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  return (
    <>
      {children}
      <div
        className="toast-container"
        role="region"
        aria-label="Notifications"
        aria-live="polite"
      >
        {toasts.map((t) => {
          const config = VARIANTS[t.variant] || VARIANTS.success;
          return (
            <div
              key={t.id}
              className={`toast-item toast-${t.variant}`}
              style={{
                backgroundColor: config.bg,
                borderLeft: `5px solid ${config.border}`,
                color: config.color
              }}
            >
              <span className="toast-icon">{config.icon}</span>
              <div className="toast-message-content">
                <span className="toast-badge">{config.badge}</span>
                <span className="toast-text">{t.message}</span>
              </div>
              <button
                type="button"
                className="toast-close-btn"
                onClick={() => removeToast(t.id)}
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

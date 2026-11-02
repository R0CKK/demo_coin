'use client';

import { useState, useEffect, useCallback } from 'react';

const VARIANTS = {
  success: {
    icon: '✅',
    bg: '#e8f5e9',
    border: '#4caf50',
    color: '#1b5e20',
    badge: 'Success'
  },
  error: {
    icon: '❌',
    bg: '#ffebee',
    border: '#f44336',
    color: '#b71c1c',
    badge: 'Error'
  },
  info: {
    icon: 'ℹ️',
    bg: '#e3f2fd',
    border: '#2196f3',
    color: '#0d47a1',
    badge: 'Notice'
  },
  warning: {
    icon: '⚠️',
    bg: '#fff3e0',
    border: '#ff9800',
    color: '#e65100',
    badge: 'Alert'
  }
};

export function showToast(message, variant = 'success', duration = 4500) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('carbonCoinToast', {
        detail: { message, variant, duration }
      })
    );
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

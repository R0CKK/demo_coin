'use client';

import { useEffect, useState, useRef } from 'react';

export default function AnimatedCounter({
  target = 0,
  duration = 1000,
  prefix = '',
  suffix = '',
  decimals = 0,
  className = ''
}) {
  const numTarget = Number(target) || 0;
  const [displayValue, setDisplayValue] = useState(duration === 0 ? numTarget : 0);
  const elementRef = useRef(null);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (duration === 0) {
      setDisplayValue(numTarget);
      return;
    }

    if (hasAnimated.current) {
      setDisplayValue(numTarget);
      return;
    }

    const startAnimation = () => {
      if (hasAnimated.current) return;
      hasAnimated.current = true;

      const startTime = performance.now();
      const startVal = 0;

      const step = (currentTime) => {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const easeOutProgress = 1 - Math.pow(1 - progress, 3);
        const currentVal = startVal + (numTarget - startVal) * easeOutProgress;

        setDisplayValue(currentVal);

        if (progress < 1) {
          requestAnimationFrame(step);
        } else {
          setDisplayValue(numTarget);
        }
      };

      requestAnimationFrame(step);
    };

    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      startAnimation();
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          startAnimation();
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );

    if (elementRef.current) {
      observer.observe(elementRef.current);
    }

    return () => observer.disconnect();
  }, [numTarget, duration]);

  const formattedNumber = decimals > 0
    ? displayValue.toFixed(decimals)
    : Math.round(displayValue).toLocaleString();

  return (
    <span ref={elementRef} className={className}>
      {prefix}
      {formattedNumber}
      {suffix}
    </span>
  );
}

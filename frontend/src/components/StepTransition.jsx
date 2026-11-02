'use client';

import { useEffect, useState } from 'react';

export default function StepTransition({ children, stepKey }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    setVisible(false);
    const timer = setTimeout(() => {
      setVisible(true);
    }, 40);

    return () => clearTimeout(timer);
  }, [stepKey]);

  return (
    <div
      className={`wizard-step-transition ${visible ? 'step-visible' : 'step-entering'}`}
      key={stepKey}
    >
      {children}
    </div>
  );
}

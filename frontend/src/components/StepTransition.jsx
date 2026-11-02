'use client';

export default function StepTransition({ children, stepKey }) {
  return (
    <div className="wizard-step-transition" key={stepKey}>
      {children}
    </div>
  );
}

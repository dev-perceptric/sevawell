import * as React from 'react';

/** A label with its input, and a hint below. */
export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-[13px] font-medium" style={{ color: 'var(--fg-1)' }}>
      {label}
      {children}
      {hint && <span className="text-[12.5px] font-normal leading-snug" style={{ color: 'var(--fg-2)' }}>{hint}</span>}
    </label>
  );
}

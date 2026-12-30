/** The Sevawell mark: a voice inside a speech bubble. Same drawing as web/site/public/icon.svg. */
export function SevawellMark({ size = 22 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width={size} height={size} fill="none" aria-hidden="true">
      <path d="M16 2a14 14 0 1 1-6.6 26.3L3 30l1.7-6.2A14 14 0 0 1 16 2Z" fill="#1f7a68" />
      <path d="M10 13.5v5M16 9.5v13M22 13.5v5" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

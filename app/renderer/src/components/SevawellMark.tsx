/** The Sevawell mark: a voice inside a heart. Same drawing as web/site/public/icon.svg,
 *  which scripts/make_brand_icons.py writes together with every other logo file. */
export function SevawellMark({ size = 24 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width={size} height={size} fill="none" strokeWidth="4.4" strokeLinecap="round" aria-hidden="true">
      <path d="M32 57.5C30.8 57.5 29.7 57 28.7 56.2C17.5 47.5 3.5 37 3.5 22.8C3.5 13.2 10.7 6.5 19.2 6.5C24.4 6.5 29 9 32 13.2C35 9 39.6 6.5 44.8 6.5C53.3 6.5 60.5 13.2 60.5 22.8C60.5 37 46.5 47.5 35.3 56.2C34.3 57 33.2 57.5 32 57.5Z" fill="#1f7a68" />
      <path d="M16 26.5V31.5M24 21V37M32 24.5V33.5M48 25.5V32.5" stroke="#fff" />
      <path d="M40 19V39" stroke="#ffc9a3" />
    </svg>
  );
}

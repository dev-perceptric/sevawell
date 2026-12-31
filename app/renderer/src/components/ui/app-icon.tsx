import { cn } from '@/lib/utils';

interface AppIconProps {
  size?: number;
  className?: string;
  /** Color of the mark. Defaults to the themed foreground token;
   *  pass `currentColor` to inherit the parent's text color (e.g. inside the
   *  notification toast, which recolors it per state). */
  color?: string;
}

export function AppIcon({ size = 80, className, color = 'var(--fg-1)' }: AppIconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="currentColor"
      aria-label="Sevawell"
      role="img"
      className={cn('shrink-0', className)}
      style={{ color }}
    >
      <path fillRule="evenodd" d="M32 57.5C30.8 57.5 29.7 57 28.7 56.2C17.5 47.5 3.5 37 3.5 22.8C3.5 13.2 10.7 6.5 19.2 6.5C24.4 6.5 29 9 32 13.2C35 9 39.6 6.5 44.8 6.5C53.3 6.5 60.5 13.2 60.5 22.8C60.5 37 46.5 47.5 35.3 56.2C34.3 57 33.2 57.5 32 57.5ZM18 26a3 3 0 0 1 6 0V32a3 3 0 0 1-6 0ZM29 24a3 3 0 0 1 6 0V36a3 3 0 0 1-6 0ZM40 19a3 3 0 0 1 6 0V37a3 3 0 0 1-6 0Z" />
    </svg>
  );
}

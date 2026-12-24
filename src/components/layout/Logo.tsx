/**
 * The CronoBoard mark: an open ring (a C, a clock face) whose missing quarter is a
 * note, already on its way onto the board.
 */
export function LogoMark({ size = 24, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden>
      <path d="M14 6.6a10.4 10.4 0 1 0 11.4 11.4" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
      <rect x="18.2" y="3.6" width="10.2" height="10.2" rx="3.2" fill="var(--accent)" />
    </svg>
  );
}

export const LogoWord = ({ className = '' }: { className?: string }) => (
  <span className={`tighter font-semibold ${className}`}>CronoBoard</span>
);

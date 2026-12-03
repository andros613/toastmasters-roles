/** A › arrow that points down when open: the expand/collapse control in summary tables. */
export function Chevron({ open }: { open: boolean }) {
  return (
    <svg className={`caret${open ? ' open' : ''}`} viewBox="0 0 16 16" width="16" height="16" aria-hidden>
      <path d="M6 3.5 10.5 8 6 12.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

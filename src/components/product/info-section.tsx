/** Collapsible info row (details / description / delivery / reviews) with a small plus that turns into a minus. */
export function InfoSection({
  title,
  id,
  open = false,
  children,
}: {
  title: React.ReactNode;
  id?: string;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details id={id} open={open} className="group scroll-mt-[calc(var(--header-h)+16px)] border-b border-line">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-4 text-[12px] font-semibold uppercase tracking-[0.14em] hover:text-ink/60 [&::-webkit-details-marker]:hidden">
        {title}
        <svg viewBox="0 0 12 12" className="h-3 w-3 shrink-0" aria-hidden>
          <path d="M1 6h10" stroke="currentColor" strokeWidth="1.3" />
          <path d="M6 1v10" stroke="currentColor" strokeWidth="1.3" className="origin-center transition-transform [transform-box:fill-box] duration-300 ease-[var(--ease-soft)] group-open:scale-y-0" />
        </svg>
      </summary>
      <div className="animate-fade-up pb-5 text-[14px] leading-relaxed text-ink/75">{children}</div>
    </details>
  );
}

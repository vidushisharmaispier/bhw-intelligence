/** Two overlapping speech bubbles: a thread and its replies. */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="relative inline-flex shrink-0 items-center justify-center rounded-[10px] bg-[var(--brand-bg)] ring-1 ring-[var(--brand-ring)]"
      style={{ width: size, height: size }}
    >
      <svg width={size * 0.72} height={size * 0.72} viewBox="6 5 24 24">
        <path d="M9 11.5A3.5 3.5 0 0 1 12.5 8h9A3.5 3.5 0 0 1 25 11.5v5a3.5 3.5 0 0 1-3.5 3.5H16l-4.2 3.1c-.4.3-1 0-1-.5V20A3.5 3.5 0 0 1 9 17V11.5Z" fill="#fff" />
        <path d="M27.5 14.6V18a5.5 5.5 0 0 1-5.5 5.5h-4.6a3 3 0 0 0 2.6 1.5h3.2l3.6 2.7c.4.3 1 0 1-.5V25a3 3 0 0 0 1.7-2.7v-5a3 3 0 0 0-2-2.7Z" fill="var(--brand-accent)" />
      </svg>
    </span>
  );
}

/** Logo and name. `onDark` for the sign-in page's green panel; otherwise it follows the theme. */
export function Brand({ onDark = false }: { onDark?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <BrandMark />
      <div className="leading-tight">
        <div className={onDark ? "text-[16px] font-semibold tracking-[-0.01em] text-white" : "text-[16px] font-semibold tracking-[-0.01em] text-ink"}>
          BHW Intelligence
        </div>
        <div className={onDark ? "text-xs text-white/55" : "text-xs text-faint"}>Daily reply planner</div>
      </div>
    </div>
  );
}

/** Faint speech bubbles drawn behind coloured banners and cards. */
export function BubblePattern({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 220 160" className={className} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M40 30a14 14 0 0 1 14-14h64a14 14 0 0 1 14 14v34a14 14 0 0 1-14 14H76l-20 15V78a14 14 0 0 1-16-14V30Z" />
      <path d="M150 56a10 10 0 0 1 10-10h40a10 10 0 0 1 10 10v24a10 10 0 0 1-10 10h-6v12l-14-12h-20a10 10 0 0 1-10-10V56Z" />
      <path d="M96 104a8 8 0 0 1 8-8h34a8 8 0 0 1 8 8v18a8 8 0 0 1-8 8h-20l-12 9v-9h-2a8 8 0 0 1-8-8v-18Z" />
    </svg>
  );
}

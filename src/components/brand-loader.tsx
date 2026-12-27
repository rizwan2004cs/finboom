// FinBoom logo loader, shared by route loading states. `fullscreen` covers
// the whole viewport (root-level loads); without it the loader centers inside
// the current layout (e.g. the dashboard shell's content area).
export function BrandLoader({ fullscreen = false }: { fullscreen?: boolean }) {
  return (
    <div
      className={
        fullscreen
          ? "fixed inset-0 z-[9999] flex items-center justify-center bg-surface-sunken transition-colors"
          : "flex min-h-[60vh] items-center justify-center"
      }
    >
      <div className="flex flex-col items-center gap-6 animate-fade-in">
        {/* Light: frosted glass icon */}
        <div className="relative dark:hidden">
          <div className="w-24 h-24 rounded-[22px] bg-surface border border-black/[0.06] shadow-xl flex items-center justify-center">
            <span className="text-6xl font-bold text-ink font-[var(--font-display)] tracking-tighter">F</span>
          </div>
          <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-gain shadow-[0_2px_10px_rgba(52,199,89,0.45)]" />
        </div>

        {/* Dark: --ink flips to near-white, so the mark takes --primary-foreground
            (the dark page colour) to stay legible on the tile. */}
        <div className="relative hidden dark:flex">
          <div className="w-24 h-24 rounded-[22px] bg-ink border border-white/[0.12] shadow-xl flex items-center justify-center">
            <span className="text-6xl font-bold text-primary-foreground font-[var(--font-display)] tracking-tighter">F</span>
          </div>
          <div className="absolute -top-1.5 -right-1.5 w-6 h-6 rounded-full bg-gain shadow-[0_2px_10px_rgba(52,199,89,0.45)]" />
        </div>

        {/* Brand name */}
        <span className="text-lg font-semibold tracking-wide text-ink font-[var(--font-display)]">
          FinBoom
        </span>

        {/* Subtle pulsing dot loader */}
        <div className="flex gap-1.5">
          <div className="w-1.5 h-1.5 rounded-full bg-ink-44 animate-pulse [animation-delay:0ms]" />
          <div className="w-1.5 h-1.5 rounded-full bg-ink-44 animate-pulse [animation-delay:150ms]" />
          <div className="w-1.5 h-1.5 rounded-full bg-ink-44 animate-pulse [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  )
}

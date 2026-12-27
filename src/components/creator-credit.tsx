import { CREATOR } from "@/lib/site"

/** "Built by Mohammad Rizwan", linking to the portfolio. Shown in public footers. */
export function CreatorCredit({ className = "" }: { className?: string }) {
  return (
    <p className={className}>
      Built by{" "}
      <a
        href={CREATOR.url}
        rel="author noopener"
        target="_blank"
        className="font-medium text-ink underline-offset-4 hover:underline"
      >
        {CREATOR.name}
      </a>
    </p>
  )
}

import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The workspace's one route header. Title, one sentence of orientation, and
 * the page's primary action. No eyebrow, no decorative chrome.
 */
export function PageHeader({
  title,
  description,
  icon: Icon,
  badge,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  icon?: LucideIcon;
  badge?: ReactNode;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-col gap-4 border-b border-border/60 pb-6 lg:flex-row lg:items-end lg:justify-between",
        className,
      )}
    >
      <div className="min-w-0 space-y-2">
        {badge ? (
          <div className="inline-flex items-center gap-2 rounded-md border border-border/70 bg-card px-2.5 py-1 text-xs text-muted-foreground">
            {badge}
          </div>
        ) : null}
        <div className="flex min-w-0 items-center gap-2.5">
          {Icon ? <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden="true" /> : null}
          <h1 className="min-w-0 text-xl font-semibold tracking-tight text-balance">{title}</h1>
        </div>
        {description ? (
          <p className="max-w-[65ch] text-sm leading-6 text-muted-foreground">{description}</p>
        ) : null}
        {children}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

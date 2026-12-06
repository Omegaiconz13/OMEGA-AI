import type { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A plain wrapper that keeps the landing markup's shape.
 *
 * The landing used to fade every section in the first time it scrolled into
 * view. That pattern is out: it leaves the page empty until JavaScript fires,
 * it hides content under reduced motion until an observer decides otherwise,
 * and a premium page reads confident with its content already on the ground.
 * The hero keeps its one entrance on load (animate-landing-rise); everything
 * else is simply there.
 */
export function Reveal({
  children,
  className,
  // Accepted for call-site compatibility; no animation is applied.
  delay = 0,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <div
      data-shown="true"
      style={{ "--reveal-delay": `${delay}ms` } as CSSProperties}
      className={cn("landing-reveal", className)}
    >
      {children}
    </div>
  );
}

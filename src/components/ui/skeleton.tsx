import * as React from "react";
import { cn } from "@/lib/utils";

/**
 * Animated loading placeholder for tables, cards, and drawers.
 */
function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("animate-pulse rounded-md bg-muted", className)}
      {...props}
    />
  );
}

export { Skeleton };

import * as React from "react"
import { cn } from "@/lib/utils"

export function TabsList({
  label,
  className,
  children,
}: {
  label: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        "flex items-center gap-1 overflow-x-auto border-b border-[var(--border)] px-1",
        className
      )}
    >
      {children}
    </div>
  )
}

export function TabButton({
  selected,
  className,
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      className={cn(
        "relative flex-none px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-400",
        selected
          ? "text-[var(--foreground)] after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-[var(--foreground)]"
          : "text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
        className
      )}
      {...props}
    >
      {children}
    </button>
  )
}

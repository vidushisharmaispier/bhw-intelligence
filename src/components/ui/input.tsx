import { cn } from "@/lib/utils";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export const fieldClass =
  "h-10 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-faint focus:border-ink/40 focus:outline-none focus-visible:outline-none focus:ring-3 focus:ring-ink/8 dark:bg-raised";

export function Input({ className, icon, ...props }: InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode }) {
  if (!icon) return <input className={cn(fieldClass, "rounded-full px-4", className)} {...props} />;
  return (
    <div className="relative w-full">
      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-faint">{icon}</span>
      <input className={cn(fieldClass, "rounded-full pl-10", className)} {...props} />
    </div>
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(fieldClass, "cursor-pointer rounded-full pr-9 pl-4", className)} {...props} />;
}

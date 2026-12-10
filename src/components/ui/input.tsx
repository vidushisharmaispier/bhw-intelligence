import { cn } from "@/lib/utils";
import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes } from "react";

export const fieldClass =
  "h-10 w-full rounded-lg border border-line-strong bg-surface px-3 text-sm text-ink shadow-panel placeholder:text-faint focus:border-accent focus:outline-none focus-visible:outline-none focus:ring-3 focus:ring-accent/15";

export function Input({ className, icon, ...props }: InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode }) {
  if (!icon) return <input className={cn(fieldClass, className)} {...props} />;
  return (
    <div className="relative w-full">
      <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-faint">{icon}</span>
      <input className={cn(fieldClass, "pl-9", className)} {...props} />
    </div>
  );
}

export function Select({ className, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={cn(fieldClass, "cursor-pointer pr-8", className)} {...props} />;
}

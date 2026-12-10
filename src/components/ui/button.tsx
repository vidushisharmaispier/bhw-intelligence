import { cn } from "@/lib/utils";
import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost";
type Size = "sm" | "md";

const variants: Record<Variant, string> = {
  primary: "bg-[linear-gradient(90deg,#10b981,#0d9488)] text-white shadow-[0_6px_18px_-8px_rgb(13_148_136/0.8)] hover:brightness-110 disabled:opacity-40",
  secondary: "border border-line-strong bg-surface text-ink shadow-panel hover:bg-raised disabled:opacity-50",
  ghost: "text-muted hover:bg-raised hover:text-ink disabled:opacity-50",
};
const sizes: Record<Size, string> = { sm: "h-8 px-3 text-[13px]", md: "h-10 px-4 text-sm" };

export const buttonClass = (variant: Variant = "secondary", className?: string, size: Size = "md") =>
  cn(
    "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-[background-color,filter] disabled:cursor-not-allowed",
    variants[variant],
    sizes[size],
    className,
  );

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size }) {
  return <button className={buttonClass(variant, className, size)} {...props} />;
}

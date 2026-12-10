"use client";

import { createContext, useActionState, useContext, useTransition, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import type { FormState } from "@/modules/matching/actions";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const Pending = createContext<boolean | null>(null);

/**
 * A form that sends to a server action and shows its short reply underneath.
 * With `keepValues`, what you typed stays in the fields after sending (so a mistake can be fixed
 * without typing everything again). Without it, the fields clear, which suits "Add" forms.
 */
export function ActionForm({
  action,
  children,
  className,
  keepValues = false,
}: {
  action: (prev: FormState, form: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
  keepValues?: boolean;
}) {
  const [state, formAction, isPending] = useActionState(action, null);
  const [, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const submitter = (e.nativeEvent as SubmitEvent).submitter;
    const data = new FormData(e.currentTarget, submitter);
    startTransition(() => formAction(data));
  }

  return (
    <Pending.Provider value={keepValues ? isPending : null}>
      <form action={keepValues ? undefined : formAction} onSubmit={keepValues ? onSubmit : undefined} className={className}>
        {children}
        {state?.error ? (
          <p role="alert" className="mt-2 flex items-start gap-1.5 text-[13px] text-danger">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> {state.error}
          </p>
        ) : state?.ok ? (
          <p role="status" className="mt-2 flex items-start gap-1.5 text-[13px] text-fresh">
            <CheckCircle2 className="mt-0.5 size-3.5 shrink-0" /> {state.ok}
          </p>
        ) : null}
      </form>
    </Pending.Provider>
  );
}

/** A submit button that shows it is working while the server action runs. */
export function SubmitButton({
  children,
  pendingText = "Saving…",
  variant = "primary",
  size = "sm",
  className,
}: {
  children: ReactNode;
  pendingText?: string;
  variant?: "primary" | "secondary" | "ghost";
  size?: "sm" | "md";
  className?: string;
}) {
  const { pending: formPending } = useFormStatus();
  const kept = useContext(Pending);
  const pending = kept ?? formPending;
  return (
    <button type="submit" disabled={pending} className={cn(buttonClass(variant, className, size))}>
      {pending ? (
        <>
          <Loader2 className="size-3.5 animate-spin" /> {pendingText}
        </>
      ) : (
        children
      )}
    </button>
  );
}

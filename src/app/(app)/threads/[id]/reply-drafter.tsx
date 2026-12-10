"use client";

import { useActionState, useRef, useState, useTransition, type FormEvent } from "react";
import { AlertCircle, Check, Copy, Loader2, PenLine, Sparkles } from "lucide-react";
import { draftReplyAction, type DraftState } from "@/modules/workflow/actions";
import { buttonClass } from "@/components/ui/button";
import { Select, fieldClass } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const CHANGES = [
  { value: "regenerate", label: "New version" },
  { value: "shorter", label: "Shorter" },
  { value: "longer", label: "More detail" },
  { value: "professional", label: "More professional" },
  { value: "casual", label: "More casual" },
];

/** Ask the AI for a reply, change it, edit it by hand and copy it to paste on BHW. */
export function ReplyDrafter({
  threadId, accounts, defaultAccountId, latest, configured,
}: {
  threadId: string;
  accounts: { id: string; name: string }[];
  defaultAccountId: string | null;
  latest: string | null;
  configured: boolean;
}) {
  const [state, formAction, pending] = useActionState<DraftState, FormData>(draftReplyAction, null);
  const [, startTransition] = useTransition();
  const [lastChange, setLastChange] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const text = useRef<HTMLTextAreaElement>(null);
  const draft = state?.content ?? latest ?? "";

  // Sent by hand (not as a plain form action) so the fields keep their values after each answer.
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    setLastChange(String(data.get("change") ?? ""));
    startTransition(() => formAction(data));
  }

  async function copy() {
    const value = text.current?.value ?? "";
    if (!value) return;
    await navigator.clipboard.writeText(value);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  const button = (value: string, children: React.ReactNode, primary = false) => (
    <button
      key={value}
      type="submit"
      name="change"
      value={value}
      disabled={pending}
      className={buttonClass(primary ? "primary" : "secondary", undefined, "sm")}
    >
      {pending && lastChange === value ? <Loader2 className="size-3.5 animate-spin" /> : null}
      {children}
    </button>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <input type="hidden" name="threadId" value={threadId} />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <label htmlFor="reply-account" className="text-[13px] font-medium whitespace-nowrap">Reply as</label>
        <Select id="reply-account" name="accountId" defaultValue={defaultAccountId ?? ""} className="sm:w-56">
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          <option value="">No account (just be helpful)</option>
        </Select>
        {!draft ? button("generate", <><Sparkles className="size-3.5" /> Suggest a reply</>, true) : null}
      </div>

      {!configured ? (
        <p className="text-[13px] text-warn">Add OPENAI_API_KEY to your .env file to get suggested replies.</p>
      ) : null}

      {draft ? (
        <>
          <textarea
            key={state?.id ?? "latest"}
            ref={text}
            name="current"
            defaultValue={draft}
            rows={8}
            className={cn(fieldClass, "h-auto py-2.5 text-[14.5px] leading-relaxed")}
            aria-label="Suggested reply"
          />
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={copy} className={buttonClass("primary", undefined, "sm")}>
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copied" : "Copy reply"}
            </button>
            {button("save", <><PenLine className="size-3.5" /> Save my edits</>)}
            <span className="mx-1 hidden h-5 w-px bg-line sm:block" />
            {CHANGES.map((c) => button(c.value, c.label))}
          </div>
        </>
      ) : null}
      {pending && lastChange !== "save" ? (
        <p className="flex items-center gap-2 text-[13px] text-muted"><Loader2 className="size-3.5 animate-spin" /> Writing…</p>
      ) : null}
      {!pending && state?.saved ? <p className="text-[13px] text-fresh">Your edits are saved.</p> : null}
      {!pending && state?.error ? (
        <p role="alert" className="flex items-start gap-1.5 text-[13px] text-danger">
          <AlertCircle className="mt-0.5 size-3.5 shrink-0" /> {state.error}
        </p>
      ) : null}
    </form>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { ChevronDown, Plus, Power, UserPlus, MessageSquare } from "lucide-react";
import { db } from "@/lib/db";
import { Card, PageHeader } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input, fieldClass } from "@/components/ui/input";
import { buttonClass } from "@/components/ui/button";
import { ActionForm, SubmitButton } from "@/components/action-form";
import { sortPendingThreads } from "@/modules/matching/match";
import { deleteAccount, deleteService, saveAccount, saveService, toggleAccount } from "@/modules/matching/actions";
import { cn, formatNumber } from "@/lib/utils";

export const metadata: Metadata = { title: "Account strategy" };
export const maxDuration = 60;

const KEYWORDS_SHOWN = 6;

export default async function AccountsPage() {
  await sortPendingThreads();

  const [accounts, perService, perAccount] = await Promise.all([
    db.account.findMany({
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      include: { services: { orderBy: [{ sortOrder: "asc" }, { name: "asc" }] } },
    }),
    db.serviceMatch.groupBy({ by: ["serviceId"], _count: { _all: true } }),
    db.$queryRaw<{ accountId: string; n: number }[]>`
      SELECT s."accountId", count(DISTINCT m."threadId")::int AS n
      FROM "ServiceMatch" m JOIN "Service" s ON s.id = m."serviceId"
      WHERE s."isActive"
      GROUP BY 1`,
  ]);
  const serviceCount = new Map(perService.map((r) => [r.serviceId, r._count._all]));
  const accountCount = new Map(perAccount.map((r) => [r.accountId, r.n]));

  return (
    <div className="mx-auto max-w-[1200px] space-y-6">
      <PageHeader
        title="Account strategy"
        description="Your BHW accounts and what each one sells. A thread fits a service when the service's keywords are in the thread's title or first post. When two accounts fit a thread equally well, the one higher on this page is suggested first."
      />

      {accounts.length === 0 ? (
        <Card className="px-6 py-12 text-center">
          <p className="font-medium">No accounts yet</p>
          <p className="mt-1 text-sm text-muted">Add your first BHW account below, then add the services it sells.</p>
        </Card>
      ) : null}

      {accounts.map((account) => {
        const fits = accountCount.get(account.id) ?? 0;
        return (
          <Card key={account.id} className={cn("overflow-hidden", !account.isActive && "opacity-70")}>
            <div className="flex flex-col gap-4 px-5 pt-5 pb-4 sm:flex-row sm:items-center sm:px-6">
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <Avatar name={account.name} size={44} />
                <div className="min-w-0">
                  <h2 className="flex items-center gap-2 text-[18px] font-semibold">
                    {account.name}
                    {!account.isActive ? <Badge tone="warn">Switched off</Badge> : null}
                  </h2>
                  <p className="text-[13px] text-muted">
                    {account.services.length} {account.services.length === 1 ? "service" : "services"}
                    {account.isActive ? `, ${formatNumber(fits)} ${fits === 1 ? "thread fits" : "threads fit"}` : ", not suggested for any thread"}
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                {account.isActive && fits > 0 ? (
                  <Link href={`/threads?account=${account.id}`} className={buttonClass("secondary", undefined, "sm")}>
                    <MessageSquare className="size-3.5" /> See {formatNumber(fits)} {fits === 1 ? "thread" : "threads"}
                  </Link>
                ) : null}
                <form action={toggleAccount}>
                  <input type="hidden" name="id" value={account.id} />
                  <SubmitButton variant="ghost" pendingText={account.isActive ? "Switching off…" : "Switching on…"}>
                    <Power className="size-3.5" /> {account.isActive ? "Switch off" : "Switch on"}
                  </SubmitButton>
                </form>
              </div>
            </div>

            <ul className="divide-y divide-line border-t border-line">
              {account.services.map((service) => {
                const count = serviceCount.get(service.id) ?? 0;
                const extra = service.keywords.length - KEYWORDS_SHOWN;
                return (
                  <li key={service.id}>
                    <details className="group">
                      <summary className="flex cursor-pointer list-none items-start gap-4 px-5 py-3.5 hover:bg-raised sm:px-6 [&::-webkit-details-marker]:hidden">
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2 text-[15px] font-medium">
                            {service.name}
                            {!service.isActive ? <Badge tone="warn">Off</Badge> : null}
                          </p>
                          <p className="mt-0.5 text-[13px] text-muted">
                            {service.keywords.length === 0
                              ? "No keywords, so no thread is matched to it"
                              : service.keywords.slice(0, KEYWORDS_SHOWN).join(", ") + (extra > 0 ? `, and ${extra} more` : "")}
                          </p>
                        </div>
                        <span className={cn("shrink-0 pt-0.5 text-[13px] tabular-nums", count ? "font-semibold text-accent" : "text-faint")}>
                          {formatNumber(count)} {count === 1 ? "thread" : "threads"}
                        </span>
                        <ChevronDown className="mt-0.5 size-4 shrink-0 text-faint transition-transform group-open:rotate-180" />
                      </summary>

                      <div className="space-y-3 bg-raised px-5 pt-1 pb-4 sm:px-6">
                        <ActionForm action={saveService} className="space-y-3" keepValues>
                          <input type="hidden" name="id" value={service.id} />
                          <input type="hidden" name="accountId" value={account.id} />
                          <label className="block space-y-1.5">
                            <span className="text-[13px] font-medium">Service name</span>
                            <Input name="name" defaultValue={service.name} required maxLength={80} />
                          </label>
                          <label className="block space-y-1.5">
                            <span className="text-[13px] font-medium">Keywords</span>
                            <textarea
                              name="keywords"
                              defaultValue={service.keywords.join(", ")}
                              rows={3}
                              className={cn(fieldClass, "h-auto py-2 leading-relaxed")}
                            />
                            <span className="block text-xs text-faint">Separate with commas. Plurals are found too, so &ldquo;backlink&rdquo; also finds &ldquo;backlinks&rdquo;.</span>
                          </label>
                          <label className="flex items-center gap-2 text-[13px]">
                            <input type="checkbox" name="isActive" defaultChecked={service.isActive} className="size-4 accent-[var(--accent)]" />
                            Suggest this service for matching threads
                          </label>
                          <div className="flex items-center gap-2">
                            <SubmitButton>Save service</SubmitButton>
                            {count > 0 ? (
                              <Link href={`/threads?service=${service.id}`} className={buttonClass("ghost", undefined, "sm")}>
                                See its threads
                              </Link>
                            ) : null}
                          </div>
                        </ActionForm>
                        <form action={deleteService}>
                          <input type="hidden" name="id" value={service.id} />
                          <SubmitButton variant="ghost" pendingText="Removing…" className="-ml-3 text-danger hover:text-danger">
                            Remove this service
                          </SubmitButton>
                        </form>
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>

            <details className="group border-t border-line">
              <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-[13.5px] font-medium text-accent hover:bg-raised sm:px-6 [&::-webkit-details-marker]:hidden">
                <Plus className="size-4" /> Add a service to {account.name}
              </summary>
              <ActionForm action={saveService} className="space-y-3 bg-raised px-5 pt-1 pb-4 sm:px-6">
                <input type="hidden" name="accountId" value={account.id} />
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium">Service name</span>
                  <Input name="name" required maxLength={80} placeholder="For example: Reddit upvotes" />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-[13px] font-medium">Keywords</span>
                  <textarea name="keywords" rows={2} placeholder="reddit upvotes, upvote, reddit votes" className={cn(fieldClass, "h-auto py-2")} />
                </label>
                <SubmitButton>Add service</SubmitButton>
              </ActionForm>
            </details>

            <details className="group border-t border-line">
              <summary className="cursor-pointer list-none px-5 py-3 text-[13px] text-muted hover:bg-raised sm:px-6 [&::-webkit-details-marker]:hidden">
                Reply style, rename or remove {account.name}
              </summary>
              <div className="grid gap-5 bg-raised px-5 pt-1 pb-5 sm:grid-cols-2 sm:px-6">
                <ActionForm action={saveAccount} className="space-y-2" keepValues>
                  <input type="hidden" name="id" value={account.id} />
                  <label className="block space-y-1.5">
                    <span className="text-[13px] font-medium">Account name</span>
                    <Input name="name" defaultValue={account.name} required maxLength={80} />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[13px] font-medium">Reply style notes</span>
                    <textarea
                      name="replyStyle"
                      defaultValue={account.replyStyle ?? ""}
                      rows={3}
                      maxLength={2000}
                      placeholder="For example: short and friendly, mention we have 4 years on BHW, always end with 'PM me'"
                      className={cn(fieldClass, "h-auto py-2")}
                    />
                    <span className="block text-xs text-faint">Used when the AI writes a reply as {account.name}.</span>
                  </label>
                  <SubmitButton variant="secondary">Save</SubmitButton>
                </ActionForm>
                <ActionForm action={deleteAccount} className="space-y-2" keepValues>
                  <input type="hidden" name="id" value={account.id} />
                  <p className="text-[13px] font-medium">Remove account</p>
                  <label className="flex items-start gap-2 text-[13px] text-muted">
                    <input type="checkbox" name="confirm" value="yes" className="mt-0.5 size-4 accent-[var(--danger)]" />
                    Yes, remove {account.name} and its {account.services.length} {account.services.length === 1 ? "service" : "services"}. To pause it instead, use Switch off.
                  </label>
                  <SubmitButton variant="secondary" pendingText="Removing…" className="text-danger">Remove account</SubmitButton>
                </ActionForm>
              </div>
            </details>
          </Card>
        );
      })}

      <Card className="px-5 py-5 sm:px-6">
        <h2 className="flex items-center gap-2 text-[16px] font-semibold">
          <UserPlus className="size-4.5 text-accent" /> Add an account
        </h2>
        <ActionForm action={saveAccount} className="mt-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="flex-1">
              <Input name="name" required maxLength={80} placeholder="BHW username" aria-label="Account name" />
            </div>
            <SubmitButton size="md">Add account</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}

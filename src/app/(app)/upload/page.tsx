import type { Metadata } from "next";
import { Hash } from "lucide-react";
import { Card, PageHeader } from "@/components/ui/card";
import { db } from "@/lib/db";
import { formatDate, timeAgo } from "@/lib/utils";
import { slackConfigured } from "@/modules/slack/client";
import { UploadForm } from "./upload-form";
import { SlackCheck } from "./slack-check";

export const metadata: Metadata = { title: "Upload JSON" };

function SlackText({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex gap-3.5">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-line bg-raised text-muted">
        <Hash className="size-4" />
      </span>
      <div>
        <p className="text-[15px] font-semibold">Daily file from Slack</p>
        <p className="mt-0.5 text-[13px] text-muted">{children}</p>
      </div>
    </div>
  );
}

export default async function UploadPage() {
  const slack = slackConfigured();
  const [lastCheck, lastFromSlack] = slack
    ? await Promise.all([
        db.activity.findFirst({ where: { action: "slack_checked" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
        db.upload.findFirst({ where: { slackFileId: { not: null }, status: "done" }, orderBy: { dataDate: "desc" }, select: { dataDate: true, fileName: true } }),
      ])
    : [null, null];

  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader
        title="Upload JSON"
        description="Add the daily BHW export. New threads and replies are saved, threads you already have only get their new replies, and the same file twice changes nothing. Marketplace threads are left out."
      />

      <Card className="mt-6 px-6 py-5">
        {slack ? (
          <SlackCheck>
            <SlackText>
              Picked up automatically every day between 11:00 and 11:30, with a reply in Slack when it&apos;s imported.
              {lastFromSlack ? ` Last file: ${formatDate(lastFromSlack.dataDate, false)}.` : ""}
              {lastCheck ? ` Last check ${timeAgo(lastCheck.createdAt)}.` : ""}
            </SlackText>
          </SlackCheck>
        ) : (
          <SlackText>
            Not connected yet. Add SLACK_BOT_TOKEN and SLACK_CHANNEL_ID (see the README), and the daily file is imported for you.
          </SlackText>
        )}
      </Card>

      <UploadForm />
    </div>
  );
}

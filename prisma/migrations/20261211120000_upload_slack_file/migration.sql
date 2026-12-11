-- Remember which Slack file an upload came from, so the daily check never imports it twice.
ALTER TABLE "Upload" ADD COLUMN "slackFileId" TEXT;

CREATE UNIQUE INDEX "Upload_slackFileId_key" ON "Upload"("slackFileId");

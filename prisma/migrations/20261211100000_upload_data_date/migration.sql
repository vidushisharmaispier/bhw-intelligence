-- The day an upload's data is from, so a file uploaded late still counts for its own day.
ALTER TABLE "Upload" ADD COLUMN "dataDate" TIMESTAMP(3);
UPDATE "Upload" SET "dataDate" = COALESCE("exportedAt", "createdAt");
ALTER TABLE "Upload" ALTER COLUMN "dataDate" SET NOT NULL;
ALTER TABLE "Upload" ALTER COLUMN "dataDate" SET DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "Upload_dataDate_idx" ON "Upload"("dataDate");

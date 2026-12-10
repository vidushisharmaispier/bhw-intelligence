import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/card";
import { UploadForm } from "./upload-form";

export const metadata: Metadata = { title: "Upload JSON" };

export default function UploadPage() {
  return (
    <div className="mx-auto max-w-[760px]">
      <PageHeader
        title="Upload JSON"
        description="Add the daily BHW export. New threads and replies are saved, threads you already have only get their new replies, and the same file twice changes nothing. Marketplace threads are left out."
      />
      <UploadForm />
    </div>
  );
}

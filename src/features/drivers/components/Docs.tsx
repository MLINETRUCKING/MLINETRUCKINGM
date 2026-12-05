import { FileText, Upload } from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";

import { uploadFn } from "@/features/compliance/compliance.functions";

/** Document links plus an upload button for a task or inspection. */
export function Docs({ docs, target, canUpload, onUploaded }: { docs: { id: string; name: string }[]; target: { taskId?: string; inspectionId?: string }; canUpload: boolean; onUploaded: () => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      {docs.map((d) => (
        <a key={d.id} href={`/api/documents/${d.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] text-muted-foreground hover:text-foreground">
          <FileText className="size-3.5" /> {d.name}
        </a>
      ))}
      {canUpload ? (
        <>
          <button type="button" onClick={() => ref.current?.click()} className="inline-flex items-center gap-1 rounded-[8px] bg-accent px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground">
            <Upload className="size-3" /> Upload
          </button>
          <input
            ref={ref}
            type="file"
            accept="application/pdf,image/*"
            className="sr-only"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const fd = new FormData();
              for (const [k, v] of Object.entries(target)) if (v) fd.set(k, v);
              fd.set("file", file);
              try {
                await uploadFn({ data: fd });
                toast.success("Uploaded");
                onUploaded();
              } catch (err) {
                toast.error(err instanceof Error ? err.message : "Upload failed");
              }
              e.target.value = "";
            }}
          />
        </>
      ) : null}
    </span>
  );
}

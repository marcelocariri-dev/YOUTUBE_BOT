import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MediaFormat } from "@/domain/media";
import type { DownloadState } from "../hooks/useFileDownload";
import { DownloadStatus } from "./DownloadStatus";

interface SelectionBarProps {
  selectedCount: number;
  format: MediaFormat;
  download: DownloadState;
  onDownload: () => void;
  onCancel: () => void;
}

export function SelectionBar({ selectedCount, format, download, onDownload, onCancel }: SelectionBarProps) {
  const busy = download.status === "downloading";

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 flex justify-center bg-linear-to-b from-transparent to-black to-40% p-4">
      <div className="pointer-events-auto flex w-full max-w-[1040px] flex-wrap items-center justify-between gap-4 rounded-[14px] border border-border bg-card py-3 pr-3 pl-5">
        <div className="flex flex-col gap-1">
          <span className="text-sm text-[#bbb]">
            <strong className="text-success">{selectedCount}</strong> selecionadas · formato{" "}
            <strong className="font-mono text-[#eee] uppercase">{format}</strong>
          </span>
          <DownloadStatus state={download} onCancel={onCancel} />
        </div>
        <Button size="lg" className="rounded-[10px]" onClick={onDownload} disabled={busy || selectedCount === 0}>
          {busy && <Loader2 className="animate-spin" />}
          Baixar selecionadas
        </Button>
      </div>
    </div>
  );
}

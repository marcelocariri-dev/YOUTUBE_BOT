import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { MediaFormat, Playlist } from "@/domain/media";
import { formatTotal } from "@/lib/format";
import type { DownloadState } from "../hooks/useFileDownload";
import type { usePlaylistSelection } from "../hooks/usePlaylistSelection";
import { SelectionBar } from "./SelectionBar";
import { TrackTable } from "./TrackTable";

interface PlaylistScreenProps {
  playlist: Playlist;
  selection: ReturnType<typeof usePlaylistSelection>;
  format: MediaFormat;
  download: DownloadState;
  onBack: () => void;
  onDownload: () => void;
  onCancelDownload: () => void;
}

export function PlaylistScreen({ playlist, selection, format, download, onBack, onDownload, onCancelDownload }: PlaylistScreenProps) {
  return (
    <>
      <main className="mx-auto flex w-full max-w-[1040px] flex-1 flex-col gap-6 px-[clamp(16px,4vw,32px)] pt-10 pb-36">
        <div>
          <Button onClick={onBack} className="rounded-[10px]">
            <ArrowLeft /> Voltar
          </Button>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-5">
          <div className="flex flex-col gap-1.5">
            <span className="font-mono text-xs font-medium tracking-[0.08em] text-success uppercase">Playlist</span>
            <h2 className="m-0 text-[32px] font-extrabold tracking-[-0.03em]">{playlist.title}</h2>
            <span className="text-sm text-[#7a7a7a]">
              {playlist.trackCount} músicas · {formatTotal(playlist.totalDurationSeconds)}
              {playlist.author && ` · ${playlist.author}`}
            </span>
          </div>
          <Button variant="outline" size="sm" className="rounded-[10px] font-semibold" onClick={selection.toggleAll}>
            {selection.allSelected ? "Desmarcar todas" : "Selecionar todas"}
          </Button>
        </div>

        <TrackTable tracks={playlist.tracks} isSelected={selection.isSelected} onToggle={selection.toggle} />
      </main>

      <SelectionBar
        selectedCount={selection.selectedIds.length}
        format={format}
        download={download}
        onDownload={onDownload}
        onCancel={onCancelDownload}
      />
    </>
  );
}

import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DownloadMode, MediaFormat } from "@/domain/media";
import type { DownloadState } from "../hooks/useFileDownload";
import { DownloadStatus } from "./DownloadStatus";
import { ModeSwitch } from "./ModeSwitch";
import { UrlBar } from "./UrlBar";

const COPY: Record<DownloadMode, { placeholder: string; helper: string }> = {
  playlist: {
    placeholder: "Cole o link da playlist…",
    helper: "Escolha as faixas antes de baixar ou baixe a playlist inteira",
  },
  video: {
    placeholder: "Cole o link do vídeo…",
    helper: "Um arquivo por link · MP3 até 320 kbps · MP4 até 1080p",
  },
};

interface HomeScreenProps {
  mode: DownloadMode;
  onModeChange: (mode: DownloadMode) => void;
  url: string;
  onUrlChange: (url: string) => void;
  format: MediaFormat;
  onFormatChange: (format: MediaFormat) => void;
  download: DownloadState;
  onDownload: () => void;
  onCancelDownload: () => void;
  onChooseTracks: () => void;
  loadingPlaylist: boolean;
  error: string | null;
}

export function HomeScreen(props: HomeScreenProps) {
  const { mode, download, loadingPlaylist } = props;
  const busy = download.status === "downloading";

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-7 px-5 pt-16 pb-24">
      <div className="flex max-w-[640px] flex-col gap-3 text-center">
        <h1 className="m-0 text-[clamp(34px,5vw,56px)] leading-[1.02] font-extrabold tracking-[-0.035em] text-balance">
          Cole o link.
          <br />
          Baixe em MP3 ou MP4.
        </h1>
        <p className="m-0 text-base leading-normal text-muted-foreground">Vídeos únicos ou playlists inteiras, sem cadastro.</p>
      </div>

      <ModeSwitch value={mode} onChange={props.onModeChange} />

      <div className="flex w-full max-w-[720px] flex-col gap-3.5">
        <UrlBar
          url={props.url}
          onUrlChange={props.onUrlChange}
          format={props.format}
          onFormatChange={props.onFormatChange}
          placeholder={COPY[mode].placeholder}
          busy={busy}
          onSubmit={props.onDownload}
        />

        {mode === "playlist" && (
          <div className="flex justify-center">
            <Button variant="success" size="lg" onClick={props.onChooseTracks} disabled={loadingPlaylist || busy}>
              {loadingPlaylist && <Loader2 className="animate-spin" />}
              Escolher músicas
            </Button>
          </div>
        )}

        <DownloadStatus
          state={download}
          fallback={COPY[mode].helper}
          error={props.error}
          onCancel={props.onCancelDownload}
          className="text-center"
        />
      </div>
    </main>
  );
}

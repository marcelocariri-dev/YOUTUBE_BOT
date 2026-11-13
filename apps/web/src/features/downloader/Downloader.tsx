import { useState } from "react";
import type { DownloadMode, MediaFormat } from "@/domain/media";
import { mediaService } from "@/services/mediaService";
import { BackgroundVideo } from "./components/BackgroundVideo";
import { HomeScreen } from "./components/HomeScreen";
import { PlaylistScreen } from "./components/PlaylistScreen";
import { SiteHeader } from "./components/SiteHeader";
import { useFileDownload } from "./hooks/useFileDownload";
import { usePlaylist } from "./hooks/usePlaylist";
import { usePlaylistSelection } from "./hooks/usePlaylistSelection";

const BACKGROUND_VIDEO_ID = "E2vONfzoyRI";

type Screen = "home" | "tracks";

export function Downloader() {
  const [screen, setScreen] = useState<Screen>("home");
  const [mode, setMode] = useState<DownloadMode>("video");
  const [format, setFormat] = useState<MediaFormat>("mp3");
  const [url, setUrl] = useState("");

  const download = useFileDownload();
  const playlist = usePlaylist();
  const selection = usePlaylistSelection(playlist.playlist);

  const resetFeedback = () => {
    download.reset();
    playlist.clearError();
  };

  /** "Baixar" na tela inicial: vídeo único ou a playlist inteira. */
  const downloadFromHome = () => {
    resetFeedback();
    void download.start((options) =>
      mode === "video"
        ? mediaService.downloadVideo({ url, format }, options)
        : mediaService.downloadPlaylist({ url, format }, options),
    );
  };

  const chooseTracks = async () => {
    resetFeedback();
    const loaded = await playlist.load(url);
    if (!loaded) return;
    selection.reset();
    setScreen("tracks");
  };

  const downloadSelected = () => {
    void download.start((options) =>
      mediaService.downloadPlaylist({ url, format, videoIds: selection.selectedIds }, options),
    );
  };

  return (
    <div className="relative isolate flex min-h-screen flex-col">
      {screen === "home" && <BackgroundVideo videoId={BACKGROUND_VIDEO_ID} />}
      <SiteHeader />

      {screen === "home" || !playlist.playlist ? (
        <HomeScreen
          mode={mode}
          onModeChange={(m) => {
            setMode(m);
            resetFeedback();
          }}
          url={url}
          onUrlChange={setUrl}
          format={format}
          onFormatChange={setFormat}
          download={download.state}
          onDownload={downloadFromHome}
          onCancelDownload={download.cancel}
          onChooseTracks={chooseTracks}
          loadingPlaylist={playlist.loading}
          error={playlist.error}
        />
      ) : (
        <PlaylistScreen
          playlist={playlist.playlist}
          selection={selection}
          format={format}
          download={download.state}
          onBack={() => {
            download.cancel();
            resetFeedback();
            setScreen("home");
          }}
          onDownload={downloadSelected}
          onCancelDownload={download.cancel}
        />
      )}
    </div>
  );
}

import { DownloadPlaylist, DownloadVideo, GetPlaylist, GetVideoInfo } from "../application/index.js";
import { ZipArchiveWriter } from "../infrastructure/archive/ZipArchiveWriter.js";
import { createYtdl } from "../infrastructure/youtube/createYtdl.js";
import { YtdlMediaStreamer } from "../infrastructure/youtube/YtdlMediaStreamer.js";
import { YtdlPlaylistRepository } from "../infrastructure/youtube/YtdlPlaylistRepository.js";
import { YtdlVideoRepository } from "../infrastructure/youtube/YtdlVideoRepository.js";
import { PlaylistController } from "../presentation/http/controllers/PlaylistController.js";
import { VideoController } from "../presentation/http/controllers/VideoController.js";
import { env } from "./config/env.js";

/** Composition root: o único lugar que conhece as implementações concretas. */
export function buildContainer() {
  const ytdl = createYtdl(env.cookiesPath);

  const videos = new YtdlVideoRepository(ytdl);
  const playlists = new YtdlPlaylistRepository(ytdl);
  const streamer = new YtdlMediaStreamer(ytdl, env.ffmpegPath);
  const archive = new ZipArchiveWriter();

  return {
    videoController: new VideoController(new GetVideoInfo(videos), new DownloadVideo(videos, streamer)),
    playlistController: new PlaylistController(
      new GetPlaylist(playlists, env.playlistMaxItems),
      new DownloadPlaylist(playlists, streamer, archive, env.playlistMaxItems),
    ),
  };
}

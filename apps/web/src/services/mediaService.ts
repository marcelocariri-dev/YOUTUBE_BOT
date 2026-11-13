import type { MediaFormat, Playlist, Video } from "@/domain/media";
import { getJson, postForFile, type DownloadedFile, type FileRequestOptions } from "./httpClient";

export const mediaService = {
  getVideo: (url: string, signal?: AbortSignal) => getJson<Video>("/videos", { url }, signal),

  getPlaylist: (url: string, signal?: AbortSignal) => getJson<Playlist>("/playlists", { url }, signal),

  downloadVideo: (input: { url: string; format: MediaFormat }, options?: FileRequestOptions): Promise<DownloadedFile> =>
    postForFile("/downloads/video", input, options),

  /** Sem `videoIds` a API baixa a playlist inteira. */
  downloadPlaylist: (
    input: { url: string; format: MediaFormat; videoIds?: string[] },
    options?: FileRequestOptions,
  ): Promise<DownloadedFile> => postForFile("/downloads/playlist", input, options),
};

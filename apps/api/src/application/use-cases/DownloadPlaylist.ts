import {
  DomainError,
  MediaFormat,
  PlaylistId,
  type ArchiveWriter,
  type MediaStreamer,
  type PlaylistRepository,
} from "../../domain/index.js";
import type { FileStream } from "../dtos/index.js";

export interface DownloadPlaylistInput {
  url: string;
  format: string;
  /** Faixas escolhidas. Vazio ou ausente = playlist inteira. */
  videoIds?: string[];
}

export class DownloadPlaylist {
  constructor(
    private readonly playlists: PlaylistRepository,
    private readonly streamer: MediaStreamer,
    private readonly archive: ArchiveWriter,
    private readonly maxItems: number,
  ) {}

  async execute(input: DownloadPlaylistInput): Promise<FileStream> {
    const format = MediaFormat.create(input.format);
    const playlist = await this.playlists.findById(PlaylistId.fromUrl(input.url), { limit: this.maxItems });
    const tracks = playlist.select(input.videoIds);

    if (tracks.length > this.maxItems) {
      throw new DomainError("LIMIT_EXCEEDED", `Máximo de ${this.maxItems} faixas por download.`);
    }

    const digits = String(tracks.length).length;
    const entries = tracks.map((video, i) => ({
      name: `${String(i + 1).padStart(digits, "0")} - ${video.fileName(format)}`,
      open: () => this.streamer.stream(video, format),
    }));

    return {
      fileName: playlist.archiveName(),
      mimeType: "application/zip",
      stream: this.archive.write(entries),
    };
  }
}

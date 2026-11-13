import { MediaFormat, VideoId, type MediaStreamer, type VideoRepository } from "../../domain/index.js";
import type { FileStream } from "../dtos/index.js";

export class DownloadVideo {
  constructor(
    private readonly videos: VideoRepository,
    private readonly streamer: MediaStreamer,
  ) {}

  async execute(input: { url: string; format: string }): Promise<FileStream> {
    const format = MediaFormat.create(input.format);
    // Buscar antes de transmitir: erros (privado, removido, bloqueado) aparecem antes do primeiro byte.
    const video = await this.videos.findById(VideoId.fromUrl(input.url));

    return {
      fileName: video.fileName(format),
      mimeType: format.mimeType,
      stream: this.streamer.stream(video, format),
    };
  }
}

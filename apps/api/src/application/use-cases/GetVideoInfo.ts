import { VideoId, type VideoRepository } from "../../domain/index.js";
import { toVideoDTO, type VideoDTO } from "../dtos/index.js";

export class GetVideoInfo {
  constructor(private readonly videos: VideoRepository) {}

  async execute(input: { url: string }): Promise<VideoDTO> {
    const video = await this.videos.findById(VideoId.fromUrl(input.url));
    return toVideoDTO(video);
  }
}

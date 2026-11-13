import type { Ytdl } from "@distube/ytdl-core";
import { Video, type VideoId, type VideoRepository } from "../../domain/index.js";
import { bestThumbnail } from "./bestThumbnail.js";
import { translateYtdlError } from "./translateYtdlError.js";

export class YtdlVideoRepository implements VideoRepository {
  constructor(private readonly ytdl: Ytdl) {}

  async findById(id: VideoId): Promise<Video> {
    try {
      const { videoDetails: d } = await this.ytdl.getInfo(id.value);
      return Video.create({
        id: d.id,
        title: d.title,
        author: d.author.name,
        durationSeconds: d.lengthSeconds,
        thumbnailUrl: bestThumbnail(d.thumbnails),
      });
    } catch (error) {
      throw translateYtdlError(error);
    }
  }
}

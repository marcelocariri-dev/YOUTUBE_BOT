import type { Video } from "../entities/Video.js";
import type { VideoId } from "../value-objects/VideoId.js";

export interface VideoRepository {
  findById(id: VideoId): Promise<Video>;
}

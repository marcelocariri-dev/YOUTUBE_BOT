import type { Ytdl } from "@distube/ytdl-core";
import { Playlist, Video, type PlaylistId, type PlaylistRepository } from "../../domain/index.js";
import { bestThumbnail } from "./bestThumbnail.js";
import { translateYtdlError } from "./translateYtdlError.js";

export class YtdlPlaylistRepository implements PlaylistRepository {
  constructor(private readonly ytdl: Ytdl) {}

  async findById(id: PlaylistId, options?: { limit?: number }): Promise<Playlist> {
    try {
      const info = await this.ytdl.getPlaylist(id.value, { limit: options?.limit });
      return Playlist.create({
        id: info.id,
        title: info.title ?? "",
        author: info.author.name ?? "",
        thumbnailUrl: bestThumbnail(info.thumbnails),
        tracks: info.videos
          .filter((v) => !v.isLive && !v.isUpcoming)
          .map((v) =>
            Video.create({
              id: v.id,
              title: v.title,
              author: v.author.name ?? "",
              durationSeconds: v.lengthSeconds ?? 0,
              thumbnailUrl: bestThumbnail(v.thumbnails),
            }),
          ),
      });
    } catch (error) {
      throw translateYtdlError(error);
    }
  }
}

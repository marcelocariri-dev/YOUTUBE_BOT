import type { Thumbnail } from "@distube/ytdl-core";

export function bestThumbnail(thumbnails: readonly Thumbnail[]): string | undefined {
  return [...thumbnails].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]?.url;
}

import type { Readable } from "node:stream";
import type { Playlist, Video } from "../../domain/index.js";

export interface VideoDTO {
  id: string;
  url: string;
  title: string;
  author: string;
  durationSeconds: number;
  thumbnailUrl: string | null;
}

export interface PlaylistDTO {
  id: string;
  title: string;
  author: string;
  thumbnailUrl: string | null;
  trackCount: number;
  totalDurationSeconds: number;
  tracks: VideoDTO[];
}

/** Arquivo pronto para ser enviado ao cliente. */
export interface FileStream {
  fileName: string;
  mimeType: string;
  stream: Readable;
}

export const toVideoDTO = (v: Video): VideoDTO => ({
  id: v.id,
  url: v.url,
  title: v.title,
  author: v.author,
  durationSeconds: v.durationSeconds,
  thumbnailUrl: v.thumbnailUrl ?? null,
});

export const toPlaylistDTO = (p: Playlist): PlaylistDTO => ({
  id: p.id,
  title: p.title,
  author: p.author,
  thumbnailUrl: p.thumbnailUrl ?? null,
  trackCount: p.tracks.length,
  totalDurationSeconds: p.totalDurationSeconds,
  tracks: p.tracks.map(toVideoDTO),
});

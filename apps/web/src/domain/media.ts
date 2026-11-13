export type MediaFormat = "mp3" | "mp4";
export type DownloadMode = "video" | "playlist";

export interface Video {
  id: string;
  url: string;
  title: string;
  author: string;
  durationSeconds: number;
  thumbnailUrl: string | null;
}

export interface Playlist {
  id: string;
  title: string;
  author: string;
  thumbnailUrl: string | null;
  trackCount: number;
  totalDurationSeconds: number;
  tracks: Video[];
}

export const MEDIA_FORMATS: readonly MediaFormat[] = ["mp3", "mp4"];

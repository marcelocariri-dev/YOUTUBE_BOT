import { DomainError } from "../../shared/DomainError.js";
import { safeFileName } from "../../shared/safeFileName.js";
import type { Video } from "./Video.js";

export interface PlaylistProps {
  id: string;
  title: string;
  author: string;
  thumbnailUrl?: string;
  tracks: Video[];
}

export class Playlist {
  private constructor(private readonly props: PlaylistProps) {}

  static create(props: PlaylistProps): Playlist {
    return new Playlist({ ...props, title: props.title.trim() || "Playlist" });
  }

  get id() { return this.props.id; }
  get title() { return this.props.title; }
  get author() { return this.props.author; }
  get thumbnailUrl() { return this.props.thumbnailUrl; }
  get tracks(): readonly Video[] { return this.props.tracks; }

  get totalDurationSeconds(): number {
    return this.props.tracks.reduce((sum, t) => sum + t.durationSeconds, 0);
  }

  /** Faixas escolhidas, na ordem da playlist. Sem seleção = playlist inteira. */
  select(videoIds?: readonly string[]): Video[] {
    if (!videoIds || videoIds.length === 0) return [...this.props.tracks];

    const wanted = new Set(videoIds);
    const selected = this.props.tracks.filter((t) => wanted.has(t.id));
    if (selected.length === 0) {
      throw new DomainError("EMPTY_SELECTION", "Nenhuma das faixas escolhidas pertence a esta playlist.");
    }
    return selected;
  }

  archiveName(): string {
    return `${safeFileName(this.title)}.zip`;
  }
}

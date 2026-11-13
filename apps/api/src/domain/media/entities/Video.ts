import { safeFileName } from "../../shared/safeFileName.js";
import type { MediaFormat } from "../value-objects/MediaFormat.js";

export interface VideoProps {
  id: string;
  title: string;
  author: string;
  durationSeconds: number;
  thumbnailUrl?: string;
}

export class Video {
  private constructor(private readonly props: VideoProps) {}

  static create(props: VideoProps): Video {
    return new Video({
      ...props,
      title: props.title.trim() || "Sem título",
      // Canais automáticos de música vêm como "Artista - Topic".
      author: props.author.replace(/\s+-\s+Topic$/i, "").trim() || "Desconhecido",
      durationSeconds: Math.max(0, Math.round(props.durationSeconds)),
    });
  }

  get id() { return this.props.id; }
  get title() { return this.props.title; }
  get author() { return this.props.author; }
  get durationSeconds() { return this.props.durationSeconds; }
  get thumbnailUrl() { return this.props.thumbnailUrl; }
  get url() { return `https://www.youtube.com/watch?v=${this.props.id}`; }

  fileName(format: MediaFormat): string {
    return safeFileName(`${this.author} - ${this.title}`) + format.extension;
  }
}

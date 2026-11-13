import { DomainError } from "../../shared/DomainError.js";

export type MediaFormatKind = "mp3" | "mp4";

const MIME: Record<MediaFormatKind, string> = {
  mp3: "audio/mpeg",
  mp4: "video/mp4",
};

export class MediaFormat {
  private constructor(public readonly kind: MediaFormatKind) {}

  static create(raw: string): MediaFormat {
    const kind = raw.trim().toLowerCase();
    if (kind !== "mp3" && kind !== "mp4") {
      throw new DomainError("INVALID_FORMAT", `Formato "${raw}" não suportado. Use mp3 ou mp4.`);
    }
    return new MediaFormat(kind);
  }

  get isAudio(): boolean {
    return this.kind === "mp3";
  }

  get extension(): string {
    return `.${this.kind}`;
  }

  get mimeType(): string {
    return MIME[this.kind];
  }
}

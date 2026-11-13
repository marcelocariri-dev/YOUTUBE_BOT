import { DomainError } from "../../shared/DomainError.js";

const ID = /^[A-Za-z0-9_-]{11}$/;
const PATH_PREFIXES = ["shorts", "embed", "live", "v"];

export class VideoId {
  private constructor(public readonly value: string) {}

  /** Aceita um ID puro ou links watch, youtu.be, shorts, embed, live e music.youtube.com. */
  static fromUrl(input: string): VideoId {
    const raw = input.trim();
    if (ID.test(raw)) return new VideoId(raw);

    const url = parseUrl(raw);
    const candidate = url ? extract(url) : undefined;
    if (!candidate || !ID.test(candidate)) {
      throw new DomainError("INVALID_URL", "Link de vídeo do YouTube inválido.");
    }
    return new VideoId(candidate);
  }

  get url(): string {
    return `https://www.youtube.com/watch?v=${this.value}`;
  }
}

function extract(url: URL): string | undefined {
  if (url.hostname === "youtu.be") return url.pathname.split("/")[1];
  if (!isYoutubeHost(url.hostname)) return undefined;

  const v = url.searchParams.get("v");
  if (v) return v;

  const [prefix, id] = url.pathname.split("/").filter(Boolean);
  return prefix && PATH_PREFIXES.includes(prefix) ? id : undefined;
}

export function isYoutubeHost(hostname: string): boolean {
  return hostname === "youtube.com" || hostname.endsWith(".youtube.com");
}

export function parseUrl(raw: string): URL | undefined {
  try {
    return new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return undefined;
  }
}

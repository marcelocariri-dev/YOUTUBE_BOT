import { DomainError } from "../../shared/DomainError.js";
import { isYoutubeHost, parseUrl } from "./VideoId.js";

const ID = /^[A-Za-z0-9_-]{13,64}$/;

export class PlaylistId {
  private constructor(public readonly value: string) {}

  /** Aceita um ID puro ou qualquer link do YouTube com o parâmetro `list`. */
  static fromUrl(input: string): PlaylistId {
    const raw = input.trim();
    if (ID.test(raw)) return PlaylistId.validated(raw);

    const url = parseUrl(raw);
    const list = url && isYoutubeHost(url.hostname) ? url.searchParams.get("list") : null;
    if (!list || !ID.test(list)) {
      throw new DomainError("INVALID_URL", "Link de playlist do YouTube inválido (falta o parâmetro list).");
    }
    return PlaylistId.validated(list);
  }

  private static validated(id: string): PlaylistId {
    // Mixes automáticos (RD...) não são playlists fixas, exceto as listas oficiais do YouTube Music.
    if (id.startsWith("RD") && !id.startsWith("RDCLAK5uy_")) {
      throw new DomainError("INVALID_URL", "Mixes automáticos do YouTube não são suportados. Use uma playlist salva.");
    }
    return new PlaylistId(id);
  }

  get url(): string {
    return `https://www.youtube.com/playlist?list=${this.value}`;
  }
}

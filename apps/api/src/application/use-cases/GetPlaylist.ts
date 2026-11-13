import { PlaylistId, type PlaylistRepository } from "../../domain/index.js";
import { toPlaylistDTO, type PlaylistDTO } from "../dtos/index.js";

export class GetPlaylist {
  constructor(
    private readonly playlists: PlaylistRepository,
    private readonly maxItems: number,
  ) {}

  async execute(input: { url: string }): Promise<PlaylistDTO> {
    const playlist = await this.playlists.findById(PlaylistId.fromUrl(input.url), { limit: this.maxItems });
    return toPlaylistDTO(playlist);
  }
}

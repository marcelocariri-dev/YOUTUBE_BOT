import type { Playlist } from "../entities/Playlist.js";
import type { PlaylistId } from "../value-objects/PlaylistId.js";

export interface PlaylistRepository {
  findById(id: PlaylistId, options?: { limit?: number }): Promise<Playlist>;
}

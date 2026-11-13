import type { Request, Response } from "express";
import type { DownloadPlaylist, GetPlaylist } from "../../../application/index.js";
import { downloadPlaylistSchema, urlQuerySchema } from "../schemas.js";
import { sendFile } from "../sendFile.js";

export class PlaylistController {
  constructor(
    private readonly getPlaylist: GetPlaylist,
    private readonly downloadPlaylist: DownloadPlaylist,
  ) {}

  /** GET /api/playlists?url= */
  show = async (req: Request, res: Response) => {
    const { url } = urlQuerySchema.parse(req.query);
    res.json(await this.getPlaylist.execute({ url }));
  };

  /** POST /api/downloads/playlist */
  download = async (req: Request, res: Response) => {
    const input = downloadPlaylistSchema.parse(req.body);
    await sendFile(res, await this.downloadPlaylist.execute(input));
  };
}

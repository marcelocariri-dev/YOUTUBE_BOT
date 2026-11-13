import type { Request, Response } from "express";
import type { DownloadVideo, GetVideoInfo } from "../../../application/index.js";
import { downloadVideoSchema, urlQuerySchema } from "../schemas.js";
import { sendFile } from "../sendFile.js";

export class VideoController {
  constructor(
    private readonly getVideoInfo: GetVideoInfo,
    private readonly downloadVideo: DownloadVideo,
  ) {}

  /** GET /api/videos?url= */
  show = async (req: Request, res: Response) => {
    const { url } = urlQuerySchema.parse(req.query);
    res.json(await this.getVideoInfo.execute({ url }));
  };

  /** POST /api/downloads/video */
  download = async (req: Request, res: Response) => {
    const input = downloadVideoSchema.parse(req.body);
    await sendFile(res, await this.downloadVideo.execute(input));
  };
}

import { Router } from "express";
import type { PlaylistController } from "./controllers/PlaylistController.js";
import type { VideoController } from "./controllers/VideoController.js";

export function createRoutes(videos: VideoController, playlists: PlaylistController): Router {
  const router = Router();

  router.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  router.get("/videos", videos.show);
  router.get("/playlists", playlists.show);

  router.post("/downloads/video", videos.download);
  router.post("/downloads/playlist", playlists.download);

  return router;
}

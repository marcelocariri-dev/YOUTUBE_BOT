import cors from "cors";
import express from "express";
import { errorHandler, notFound } from "../presentation/http/middlewares/errorHandler.js";
import { createRoutes } from "../presentation/http/routes.js";
import { env } from "./config/env.js";
import { buildContainer } from "./container.js";

export function createApp() {
  const { videoController, playlistController } = buildContainer();
  const app = express();

  app.use(cors({ origin: env.corsOrigin, exposedHeaders: ["Content-Disposition"] }));
  app.use(express.json({ limit: "100kb" }));
  app.use("/api", createRoutes(videoController, playlistController));
  app.use(notFound);
  app.use(errorHandler);

  return app;
}

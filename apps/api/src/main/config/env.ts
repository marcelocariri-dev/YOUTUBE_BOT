import { createRequire } from "node:module";

// ffmpeg-static é CommonJS e exporta só o caminho do binário.
const ffmpegStatic = createRequire(import.meta.url)("ffmpeg-static") as string | null;

function int(value: string | undefined, fallback: number): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
}

const ffmpegPath = process.env.FFMPEG_PATH || ffmpegStatic;
if (!ffmpegPath) throw new Error("ffmpeg não encontrado. Instale o ffmpeg ou defina FFMPEG_PATH.");

export const env = {
  port: int(process.env.PORT, 3333),
  corsOrigin: process.env.CORS_ORIGIN?.split(",").map((o) => o.trim()) ?? "*",
  cookiesPath: process.env.YT_COOKIES_PATH || undefined,
  playlistMaxItems: int(process.env.PLAYLIST_MAX_ITEMS, 200),
  ffmpegPath,
} as const;

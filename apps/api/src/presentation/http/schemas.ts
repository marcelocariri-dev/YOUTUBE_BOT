import { z } from "zod";

const url = z.string().trim().min(1, "Informe o link.").max(2048);
const format = z.enum(["mp3", "mp4"], { message: "Formato deve ser mp3 ou mp4." });

export const urlQuerySchema = z.object({ url });

export const downloadVideoSchema = z.object({ url, format });

export const downloadPlaylistSchema = z.object({
  url,
  format,
  videoIds: z.array(z.string().regex(/^[A-Za-z0-9_-]{11}$/, "ID de vídeo inválido.")).max(500).optional(),
});

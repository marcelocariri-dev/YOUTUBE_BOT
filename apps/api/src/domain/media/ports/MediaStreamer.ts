import type { Readable } from "node:stream";
import type { Video } from "../entities/Video.js";
import type { MediaFormat } from "../value-objects/MediaFormat.js";

/** Entrega os bytes de um vídeo já convertido para o formato pedido. */
export interface MediaStreamer {
  stream(video: Video, format: MediaFormat): Readable;
}

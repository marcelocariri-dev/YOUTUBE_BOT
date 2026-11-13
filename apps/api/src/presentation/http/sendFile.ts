import type { Response } from "express";
import { pipeline } from "node:stream/promises";
import type { FileStream } from "../../application/index.js";

/** Transmite o arquivo como anexo. Se o cliente desconectar, o pipeline encerra a origem. */
export async function sendFile(res: Response, file: FileStream): Promise<void> {
  const ascii = file.fileName.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "'");
  res.setHeader("Content-Type", file.mimeType);
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
  );
  res.setHeader("Cache-Control", "no-store");

  try {
    await pipeline(file.stream, res);
  } catch (err) {
    // Depois do primeiro byte não dá mais para mandar um JSON de erro; só encerramos a conexão.
    if (!res.headersSent) throw err;
    console.error("[download] interrompido:", err instanceof Error ? err.message : err);
    res.destroy();
  }
}

import { readFileSync } from "node:fs";
import { Ytdl } from "@distube/ytdl-core";

/** Uma instância por processo: guarda visitor data, tokens e o player já resolvido. */
export function createYtdl(cookiesPath?: string): Ytdl {
  const cookie = cookiesPath ? readFileSync(cookiesPath, "utf8").trim() : undefined;
  return new Ytdl(cookie ? { cookie } : {});
}

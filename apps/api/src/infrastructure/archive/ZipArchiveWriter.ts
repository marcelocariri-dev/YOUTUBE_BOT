import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import archiver from "archiver";
import type { ArchiveEntry, ArchiveWriter } from "../../domain/index.js";

/**
 * Zip sem compressão (MP3/MP4 já são comprimidos). Cada faixa é baixada inteira num arquivo
 * temporário antes de entrar no zip: assim uma faixa que falha é pulada sem corromper o zip,
 * e os nomes das que falharam vão para FALHAS.txt.
 */
export class ZipArchiveWriter implements ArchiveWriter {
  write(entries: readonly ArchiveEntry[]): Readable {
    const zip = archiver("zip", { store: true });
    void this.fill(zip, entries).catch((err) => zip.destroy(err));
    return zip;
  }

  private async fill(zip: archiver.Archiver, entries: readonly ArchiveEntry[]): Promise<void> {
    const dir = await mkdtemp(join(tmpdir(), "baixa-fm-"));
    const failures: string[] = [];
    let aborted = false;
    zip.on("close", () => (aborted = true));

    try {
      for (const [i, entry] of entries.entries()) {
        if (aborted) return;
        const tmp = join(dir, String(i));
        try {
          await pipeline(entry.open(), createWriteStream(tmp));
          await appendAndWait(zip, createReadStream(tmp), entry.name);
        } catch (err) {
          failures.push(`${entry.name}: ${err instanceof Error ? err.message : String(err)}`);
        } finally {
          await rm(tmp, { force: true });
        }
      }
      if (failures.length > 0) zip.append(failures.join("\n") + "\n", { name: "FALHAS.txt" });
      await zip.finalize();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

function appendAndWait(zip: archiver.Archiver, source: Readable, name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const onEntry = (data: archiver.EntryData) => {
      if (data.name !== name) return;
      zip.off("entry", onEntry);
      resolve();
    };
    zip.on("entry", onEntry);
    source.once("error", reject);
    zip.append(source, { name });
  });
}

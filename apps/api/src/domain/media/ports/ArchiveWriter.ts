import type { Readable } from "node:stream";

export interface ArchiveEntry {
  name: string;
  /** Aberto só quando chega a vez desta entrada, para baixar uma faixa por vez. */
  open(): Readable;
}

/** Empacota várias entradas num único arquivo (zip). Falhas em uma entrada não derrubam as outras. */
export interface ArchiveWriter {
  write(entries: readonly ArchiveEntry[]): Readable;
}

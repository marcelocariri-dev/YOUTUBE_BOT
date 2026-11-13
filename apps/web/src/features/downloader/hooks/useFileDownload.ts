import { useCallback, useRef, useState } from "react";
import { saveFile } from "@/lib/saveFile";
import type { DownloadedFile, FileRequestOptions } from "@/services/httpClient";

export type DownloadState =
  | { status: "idle" }
  | { status: "downloading"; receivedBytes: number }
  | { status: "done"; fileName: string }
  | { status: "error"; message: string };

type Request = (options: FileRequestOptions) => Promise<DownloadedFile>;

/** Executa um download, acompanha os bytes recebidos e salva o arquivo no fim. */
export function useFileDownload() {
  const [state, setState] = useState<DownloadState>({ status: "idle" });
  const controller = useRef<AbortController | null>(null);

  const start = useCallback(async (request: Request) => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setState({ status: "downloading", receivedBytes: 0 });

    try {
      const file = await request({
        signal: abort.signal,
        onProgress: (receivedBytes) => setState({ status: "downloading", receivedBytes }),
      });
      saveFile(file.blob, file.fileName);
      setState({ status: "done", fileName: file.fileName });
    } catch (error) {
      if (abort.signal.aborted) return setState({ status: "idle" });
      setState({ status: "error", message: error instanceof Error ? error.message : "Falha no download." });
    }
  }, []);

  const cancel = useCallback(() => controller.current?.abort(), []);
  const reset = useCallback(() => setState({ status: "idle" }), []);

  return { state, start, cancel, reset, isBusy: state.status === "downloading" };
}

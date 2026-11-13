const BASE_URL = import.meta.env.VITE_API_URL ?? "/api";

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface DownloadedFile {
  blob: Blob;
  fileName: string;
}

export interface FileRequestOptions {
  signal?: AbortSignal;
  /** Bytes recebidos até agora. */
  onProgress?: (receivedBytes: number) => void;
}

export async function getJson<T>(path: string, query: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}?${new URLSearchParams(query)}`, { signal });
  if (!res.ok) throw await toApiError(res);
  return res.json() as Promise<T>;
}

/** POST que devolve um arquivo, lendo o corpo aos poucos para informar o progresso. */
export async function postForFile(path: string, body: unknown, options: FileRequestOptions = {}): Promise<DownloadedFile> {
  const res = await fetch(`${BASE_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: options.signal,
  });
  if (!res.ok) throw await toApiError(res);

  const chunks: BlobPart[] = [];
  let received = 0;
  const reader = res.body!.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    options.onProgress?.(received);
  }

  return {
    blob: new Blob(chunks, { type: res.headers.get("Content-Type") ?? "application/octet-stream" }),
    fileName: fileNameFrom(res.headers.get("Content-Disposition")) ?? "download",
  };
}

async function toApiError(res: Response): Promise<ApiError> {
  try {
    const { error } = (await res.json()) as { error: { code: string; message: string } };
    return new ApiError(error.message, res.status, error.code);
  } catch {
    return new ApiError("Falha ao falar com o servidor.", res.status, "HTTP_ERROR");
  }
}

function fileNameFrom(header: string | null): string | undefined {
  if (!header) return undefined;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  if (utf8) return decodeURIComponent(utf8);
  return /filename="([^"]+)"/i.exec(header)?.[1];
}

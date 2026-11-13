import { formatBytes } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { DownloadState } from "../hooks/useFileDownload";

interface DownloadStatusProps {
  state: DownloadState;
  /** Texto mostrado quando não há download em andamento. */
  fallback?: string;
  error?: string | null;
  onCancel?: () => void;
  className?: string;
}

/** Linha de status: progresso, erro, conclusão ou o texto de ajuda. */
export function DownloadStatus({ state, fallback, error, onCancel, className }: DownloadStatusProps) {
  const base = cn("m-0 font-mono text-xs", className);

  if (error) return <p role="alert" className={cn(base, "text-destructive")}>{error}</p>;

  switch (state.status) {
    case "downloading":
      return (
        <p aria-live="polite" className={cn(base, "text-muted-foreground")}>
          {state.receivedBytes === 0 ? "Preparando o arquivo…" : `Baixando… ${formatBytes(state.receivedBytes)}`}
          {onCancel && (
            <button type="button" onClick={onCancel} className="ml-3 cursor-pointer text-primary underline-offset-2 hover:underline">
              cancelar
            </button>
          )}
        </p>
      );
    case "error":
      return <p role="alert" className={cn(base, "text-destructive")}>{state.message}</p>;
    case "done":
      return <p className={cn(base, "text-success")}>Pronto: {state.fileName}</p>;
    default:
      return fallback ? <p className={cn(base, "text-[#555]")}>{fallback}</p> : null;
  }
}

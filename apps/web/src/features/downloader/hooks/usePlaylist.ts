import { useCallback, useRef, useState } from "react";
import type { Playlist } from "@/domain/media";
import { mediaService } from "@/services/mediaService";

/** Busca a playlist na API e guarda o resultado. */
export function usePlaylist() {
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  const load = useCallback(async (url: string): Promise<Playlist | null> => {
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setLoading(true);
    setError(null);

    try {
      const result = await mediaService.getPlaylist(url, abort.signal);
      setPlaylist(result);
      return result;
    } catch (err) {
      if (!abort.signal.aborted) setError(err instanceof Error ? err.message : "Não foi possível carregar a playlist.");
      return null;
    } finally {
      if (controller.current === abort) setLoading(false);
    }
  }, []);

  return { playlist, loading, error, load, clearError: () => setError(null) };
}

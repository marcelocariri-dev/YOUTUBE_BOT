import { useCallback, useMemo, useState } from "react";
import type { Playlist } from "@/domain/media";

/** Faixas marcadas de uma playlist. Começa com todas marcadas. */
export function usePlaylistSelection(playlist: Playlist | null) {
  const [unselected, setUnselected] = useState<ReadonlySet<string>>(new Set());
  const tracks = playlist?.tracks ?? [];

  const isSelected = useCallback((id: string) => !unselected.has(id), [unselected]);

  const toggle = useCallback((id: string) => {
    setUnselected((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  const selectedIds = useMemo(() => tracks.filter((t) => !unselected.has(t.id)).map((t) => t.id), [tracks, unselected]);
  const allSelected = selectedIds.length === tracks.length;

  const toggleAll = useCallback(() => {
    setUnselected(allSelected ? new Set(tracks.map((t) => t.id)) : new Set());
  }, [allSelected, tracks]);

  const reset = useCallback(() => setUnselected(new Set()), []);

  return { isSelected, toggle, toggleAll, reset, selectedIds, allSelected };
}

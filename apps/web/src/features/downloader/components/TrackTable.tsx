import { Checkbox } from "@/components/ui/checkbox";
import type { Video } from "@/domain/media";
import { formatDuration } from "@/lib/format";
import { cn } from "@/lib/utils";

const GRID = "grid grid-cols-[32px_40px_minmax(0,1fr)_72px] sm:grid-cols-[48px_40px_minmax(0,1fr)_minmax(0,0.7fr)_72px] items-center gap-3 px-4";

interface TrackTableProps {
  tracks: readonly Video[];
  isSelected: (id: string) => boolean;
  onToggle: (id: string) => void;
}

export function TrackTable({ tracks, isSelected, onToggle }: TrackTableProps) {
  const digits = Math.max(2, String(tracks.length).length);

  return (
    <div className="overflow-hidden rounded-[14px] border border-[#1c1c1c] bg-[#070707]">
      <div className={cn(GRID, "border-b border-[#1c1c1c] bg-[#0c0c0c] py-3 font-mono text-[11px] font-medium tracking-[0.08em] text-[#666] uppercase")}>
        <span />
        <span>#</span>
        <span>Título</span>
        <span className="hidden sm:block">Artista</span>
        <span className="text-right">Duração</span>
      </div>

      <ul>
        {tracks.map((track, i) => {
          const selected = isSelected(track.id);
          return (
            <li
              key={track.id}
              onClick={() => onToggle(track.id)}
              className={cn(GRID, "cursor-pointer border-b border-[#141414] py-[15px] last:border-b-0 hover:bg-[#111]", selected && "bg-[#0b100c]")}
            >
              <Checkbox
                checked={selected}
                onClick={(e) => e.stopPropagation()}
                onCheckedChange={() => onToggle(track.id)}
                aria-label={`Selecionar ${track.title}`}
              />
              <span className="font-mono text-[13px] text-[#555]">{String(i + 1).padStart(digits, "0")}</span>
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold text-[#eee]">{track.title}</span>
                <span className="block truncate text-[13px] text-muted-foreground sm:hidden">{track.author}</span>
              </span>
              <span className="hidden truncate text-sm text-muted-foreground sm:block">{track.author}</span>
              <span className="text-right font-mono text-[13px] text-[#777]">{formatDuration(track.durationSeconds)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

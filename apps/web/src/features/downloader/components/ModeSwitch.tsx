import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import type { DownloadMode } from "@/domain/media";

const OPTIONS: { value: DownloadMode; label: string }[] = [
  { value: "playlist", label: "Playlist" },
  { value: "video", label: "Vídeo" },
];

interface ModeSwitchProps {
  value: DownloadMode;
  onChange: (mode: DownloadMode) => void;
}

export function ModeSwitch({ value, onChange }: ModeSwitchProps) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as DownloadMode)}
      className="gap-2 rounded-full border border-[#1f1f1f] bg-[#0a0a0a] p-[5px]"
    >
      {OPTIONS.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          className="h-10 rounded-full px-[22px] text-sm font-bold text-primary hover:bg-[#1a1209] data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

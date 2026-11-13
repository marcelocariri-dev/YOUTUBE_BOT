import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { MEDIA_FORMATS, type MediaFormat } from "@/domain/media";

interface FormatSwitchProps {
  value: MediaFormat;
  onChange: (format: MediaFormat) => void;
}

export function FormatSwitch({ value, onChange }: FormatSwitchProps) {
  return (
    <ToggleGroup
      type="single"
      value={value}
      onValueChange={(v) => v && onChange(v as MediaFormat)}
      aria-label="Formato"
      className="gap-0.5 rounded-[10px] border border-[#222] bg-black p-[3px]"
    >
      {MEDIA_FORMATS.map((f) => (
        <ToggleGroupItem
          key={f}
          value={f}
          className="h-9 rounded-[7px] px-3 font-mono text-[13px] font-semibold text-[#666] uppercase data-[state=on]:bg-secondary data-[state=on]:text-white"
        >
          {f}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

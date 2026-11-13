import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { MediaFormat } from "@/domain/media";
import { FormatSwitch } from "./FormatSwitch";

interface UrlBarProps {
  url: string;
  onUrlChange: (url: string) => void;
  format: MediaFormat;
  onFormatChange: (format: MediaFormat) => void;
  placeholder: string;
  busy: boolean;
  onSubmit: () => void;
}

export function UrlBar({ url, onUrlChange, format, onFormatChange, placeholder, busy, onSubmit }: UrlBarProps) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card p-2 sm:flex-nowrap"
    >
      <Input
        type="url"
        required
        value={url}
        onChange={(e) => onUrlChange(e.target.value)}
        placeholder={placeholder}
        aria-label="Link do YouTube"
        className="basis-full sm:basis-auto sm:flex-1"
      />
      <FormatSwitch value={format} onChange={onFormatChange} />
      <Button type="submit" size="lg" disabled={busy} className="flex-1 rounded-[11px] sm:flex-none">
        {busy && <Loader2 className="animate-spin" />}
        Baixar
      </Button>
    </form>
  );
}

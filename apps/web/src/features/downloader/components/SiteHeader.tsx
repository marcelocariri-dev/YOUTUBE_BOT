export function SiteHeader() {
  return (
    <header className="flex items-center justify-between border-b border-[#141414] bg-black/40 px-[clamp(20px,4vw,48px)] py-[22px] backdrop-blur-md">
      <div className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight">
        <div className="size-[22px] rounded-[6px] bg-primary" />
        <span>
          baixa<span className="text-primary">.</span>fm
        </span>
      </div>
      <nav className="flex gap-6 text-sm text-muted-foreground">
        <a href="#como-usar" className="transition-colors hover:text-foreground">
          Como usar
        </a>
      </nav>
    </header>
  );
}

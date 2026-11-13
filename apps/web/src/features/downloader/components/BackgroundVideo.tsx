interface BackgroundVideoProps {
  videoId: string;
  opacity?: number;
}

/** Vídeo do YouTube em loop, mudo e sem controles, cobrindo a tela por trás do conteúdo. */
export function BackgroundVideo({ videoId, opacity = 0.7 }: BackgroundVideoProps) {
  const params = new URLSearchParams({
    autoplay: "1",
    mute: "1",
    loop: "1",
    playlist: videoId,
    controls: "0",
    modestbranding: "1",
    rel: "0",
    playsinline: "1",
    disablekb: "1",
    iv_load_policy: "3",
  });

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-black">
      <iframe
        title="Vídeo de fundo"
        src={`https://www.youtube.com/embed/${videoId}?${params}`}
        allow="autoplay; encrypted-media; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        tabIndex={-1}
        className="absolute top-1/2 left-1/2 h-[56.25vw] min-h-screen w-screen min-w-[177.78vh] -translate-x-1/2 -translate-y-1/2 scale-115 border-0"
        style={{ opacity }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.55)_0%,rgba(0,0,0,0.85)_70%,#000_100%)]" />
    </div>
  );
}

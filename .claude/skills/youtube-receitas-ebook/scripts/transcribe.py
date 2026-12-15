#!/usr/bin/env python
"""Transcreve localmente (faster-whisper, CPU) o audio dos videos baixados.

Uso:
  .venv/Scripts/python.exe transcribe.py [bookDir] [--model small] [--only 1,2] [--force]

bookDir padrao: <raiz do projeto>/livro-de-receitas
Entrada : <bookDir>/videos/NN-<id>.mp4 , <bookDir>/fontes/NN.json
Saida   : <bookDir>/transcricoes/NN.txt  ("[mm:ss] texto")
          <bookDir>/transcricoes/NN.json (language, segments, ...)
          fontes/NN.json -> transcript, transcriptSource, transcriptLang
Sem fala (so musica): guarda contra alucinacao do Whisper; o video termina com transcript vazio e
transcriptSource "whisper-<modelo>:sem-fala" (criterios em speech_verdict).
"""
import argparse
import json
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[3]  # .../scripts -> youtube-receitas-ebook -> skills -> .claude -> raiz
FFMPEG = ROOT / "node_modules" / "ffmpeg-static" / "ffmpeg.exe"
MODELS_DIR = HERE / "whisper-models"


def probe_audio_streams(video):
    """Lista streams de audio via 'ffmpeg -i' (stderr)."""
    out = subprocess.run([str(FFMPEG), "-hide_banner", "-i", str(video)],
                         capture_output=True, text=True, encoding="utf-8", errors="replace").stderr
    streams = []
    for m in re.finditer(r"Stream #0:(\d+)(?:\[[^\]]*\])?(?:\((\w+)\))?: Audio", out):
        streams.append({"index": int(m.group(1)), "lang": m.group(2) or "und"})
    return streams


def pick_stream(streams):
    """Se houver varios, prefere o nao-ingles (original); senao o primeiro."""
    if not streams:
        return None
    non_en = [s for s in streams if s["lang"] not in ("eng", "en")]
    return (non_en or streams)[0]


def extract_wav(video, stream, wav):
    cmd = [str(FFMPEG), "-y", "-loglevel", "error", "-i", str(video)]
    if stream is not None:
        cmd += ["-map", f"0:{stream['index']}"]
    cmd += ["-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", str(wav)]
    subprocess.run(cmd, check=True)


MIN_LANG_PROB = 0.6      # abaixo disso o idioma detectado nao e confiavel (tipico de musica)
MIN_SPEECH_S = 15.0      # fala minima (apos o VAD) para considerar que ha narracao
MIN_SPEECH_RATIO = 0.05  # ... ou 5% da duracao do video
MIN_WORDS = 20


def norm_line(t):
    return re.sub(r"[^\w ]+", "", t.lower()).strip()


def speech_verdict(segments, language_probability, duration, speech_s=None):
    """Retorna (sem_fala, motivo). Guarda contra alucinacao do Whisper em audio so de musica:
    pouca/nenhuma fala depois do VAD, idioma pouco confiavel ou texto curto/repetitivo."""
    if speech_s is None:
        speech_s = sum(max(0.0, s["end"] - s["start"]) for s in segments)
    words = sum(len(s["text"].split()) for s in segments)
    if not segments or words == 0:
        return True, "nenhuma fala detectada"
    if speech_s < MIN_SPEECH_S and speech_s < MIN_SPEECH_RATIO * max(duration, 1):
        return True, f"pouca fala apos VAD ({speech_s:.0f}s de {duration:.0f}s)"
    if language_probability < MIN_LANG_PROB:
        return True, f"idioma pouco confiavel (p={language_probability:.2f})"
    if words < MIN_WORDS:
        return True, f"texto curto demais ({words} palavras)"
    lines = [norm_line(s["text"]) for s in segments]
    lines = [l for l in lines if l]
    if len(lines) >= 4:
        from collections import Counter
        top = Counter(lines).most_common(1)[0][1]
        if len(set(lines)) / len(lines) < 0.4 or top / len(lines) > 0.5:
            return True, "texto repetitivo (alucinacao)"
    tokens = " ".join(lines).split()
    if len(tokens) >= 20 and len(set(tokens)) / len(tokens) < 0.2:
        return True, "vocabulario minusculo (alucinacao)"
    return False, ""


def mmss(t):
    t = int(t)
    return f"{t // 60:02d}:{t % 60:02d}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("bookDir", nargs="?", default=str(ROOT / "livro-de-receitas"))
    ap.add_argument("--model", default="small")
    ap.add_argument("--only", default="")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()

    book = Path(a.bookDir)
    vids = {}
    for p in sorted((book / "videos").glob("*.mp4")):
        m = re.match(r"(\d+)-", p.name)
        if m:
            vids[int(m.group(1))] = p
    only = {int(x) for x in a.only.split(",") if x.strip()} if a.only else None
    todo = [n for n in sorted(vids) if only is None or n in only]

    out_dir = book / "transcricoes"
    out_dir.mkdir(exist_ok=True)
    MODELS_DIR.mkdir(exist_ok=True)

    from faster_whisper import WhisperModel
    t0 = time.time()
    print(f"[modelo] carregando {a.model} (int8, cpu)...", flush=True)
    model = WhisperModel(a.model, device="cpu", compute_type="int8",
                         download_root=str(MODELS_DIR))
    print(f"[modelo] pronto em {time.time() - t0:.0f}s", flush=True)

    total0 = time.time()
    for i, n in enumerate(todo, 1):
        nn = f"{n:02d}"
        txt_path, json_path = out_dir / f"{nn}.txt", out_dir / f"{nn}.json"
        fonte_path = book / "fontes" / f"{nn}.json"
        if txt_path.exists() and json_path.exists() and not a.force:
            print(f"[{i}/{len(todo)}] {nn} ja transcrito, pulando", flush=True)
            continue
        video = vids[n]
        s0 = time.time()
        streams = probe_audio_streams(video)
        stream = pick_stream(streams)
        print(f"[{i}/{len(todo)}] {nn} {video.name} streams={streams} -> {stream}", flush=True)
        with tempfile.TemporaryDirectory() as td:
            wav = Path(td) / "a.wav"
            extract_wav(video, stream, wav)
            segs_iter, info = model.transcribe(str(wav), beam_size=5, vad_filter=True,
                                               language=None)
            print(f"    idioma={info.language} p={info.language_probability:.2f} "
                  f"dur={info.duration:.0f}s", flush=True)
            segments = []
            for seg in segs_iter:
                text = seg.text.strip()
                if not text:
                    continue
                segments.append({"start": round(seg.start, 2), "end": round(seg.end, 2),
                                 "text": text})
                if len(segments) % 25 == 0:
                    print(f"    ... {mmss(seg.end)} / {mmss(info.duration)} "
                          f"({time.time() - s0:.0f}s)", flush=True)
        sem_fala, motivo = speech_verdict(segments, info.language_probability, info.duration,
                                          getattr(info, "duration_after_vad", None))
        if sem_fala:
            print(f"    SEM-FALA: {motivo}; transcricao descartada", flush=True)
            segments = []
        lines = [f"[{mmss(s['start'])}] {s['text']}" for s in segments]
        transcript = "\n".join(lines)
        txt_path.write_text(transcript + ("\n" if transcript else ""), encoding="utf-8")
        json_path.write_text(json.dumps({
            "language": info.language,
            "language_probability": round(info.language_probability, 4),
            "model": a.model,
            "audioStream": stream,
            "duration": round(info.duration, 2),
            "semFala": sem_fala,
            "motivoSemFala": motivo,
            "segments": segments,
        }, ensure_ascii=False, indent=2), encoding="utf-8")
        if fonte_path.exists():
            fonte = json.loads(fonte_path.read_text(encoding="utf-8"))
            fonte["transcript"] = transcript
            fonte["transcriptSource"] = f"whisper-{a.model}" + (":sem-fala" if sem_fala else "")
            fonte["transcriptLang"] = info.language
            fonte_path.write_text(json.dumps(fonte, ensure_ascii=False, indent=2),
                                  encoding="utf-8")
        print(f"[{i}/{len(todo)}] {nn} {'sem-fala' if sem_fala else 'ok'}: {len(segments)} linhas, {len(transcript)} chars, "
              f"{time.time() - s0:.0f}s", flush=True)

    print(f"[fim] total {time.time() - total0:.0f}s", flush=True)


if __name__ == "__main__":
    sys.exit(main())

// Prepara o material-fonte de cada video para escrever o ebook de receitas:
//   - descricao completa e legendas (JSON3 -> texto com [mm:ss]) lidas de forma anonima via Playwright
//   - ~16 frames JPG (largura 960) por video + candidatos de capa (85-95% da duracao)
//   - fontes/<NN>.json com tudo junto
// Uso: node prep-sources.mjs [pastaDoLivro] [--frames 16] [--only 1,2,3] [--force] [--skip-web] [--skip-frames]
//   pastaDoLivro  padrao: <projeto>/livro-de-receitas (precisa de sobremesas.json e videos/NN-<id>.mp4)
//   --only        processa so esses numeros;  --force refaz frames existentes
// Env: FFMPEG (caminho do ffmpeg). Padrao: node_modules/ffmpeg-static/ffmpeg.exe do projeto, senao "ffmpeg" no PATH.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { spawnSync } from 'child_process';

const here = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(here, '..', '..', '..', '..');
// reutiliza o launch.mjs (e o node_modules do playwright) da skill de busca/download
const { launch } = await import(pathToUrl(path.join(PROJECT_ROOT, '.claude/skills/youtube-receitas-playlist/scripts/launch.mjs')));
function pathToUrl(p) { return new URL('file:///' + p.replace(/\\/g, '/')).href; }

const args = process.argv.slice(2);
let book = path.join(PROJECT_ROOT, 'livro-de-receitas');
let nFrames = 16, only = null, force = false, skipWeb = false, skipFrames = false;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--frames') nFrames = parseInt(args[++i], 10);
  else if (a === '--only') only = args[++i].split(',').map(Number);
  else if (a === '--force') force = true;
  else if (a === '--skip-web') skipWeb = true;
  else if (a === '--skip-frames') skipFrames = true;
  else book = a;
}
const FFMPEG = process.env.FFMPEG
  || [path.join(PROJECT_ROOT, 'node_modules/ffmpeg-static/ffmpeg.exe')].find(p => fs.existsSync(p))
  || 'ffmpeg';

const idx = JSON.parse(fs.readFileSync(path.join(book, 'sobremesas.json'), 'utf8'));
const items = idx.items.filter(it => !only || only.includes(it.n));
fs.mkdirSync(path.join(book, 'fontes'), { recursive: true });
fs.mkdirSync(path.join(book, 'frames'), { recursive: true });

const pad = n => String(n).padStart(2, '0');
const mmss = ms => { const s = Math.floor(ms / 1000); return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`; };

function probeDuration(file) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-i', file], { encoding: 'utf8' });
  const m = (r.stderr || '').match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
  return m ? (+m[1]) * 3600 + (+m[2]) * 60 + parseFloat(m[3]) : 0;
}
function grab(file, t, out) {
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', t.toFixed(2), '-i', file,
    '-frames:v', '1', '-vf', 'scale=960:-2', '-q:v', '3', out], { encoding: 'utf8' });
  return r.status === 0 && fs.existsSync(out);
}

// escolhe a melhor trilha de legenda: original manual > original automatica (asr) > qualquer manual (pt, en) > qualquer
function pickTrack(tracks) {
  if (!tracks?.length) return null;
  // a trilha automatica (asr) sempre esta na lingua falada original do video
  const asr = tracks.find(t => t.kind === 'asr');
  const orig = asr?.languageCode?.split('-')[0];
  const manual = tracks.filter(t => t.kind !== 'asr');
  if (orig) return manual.find(t => t.languageCode.split('-')[0] === orig) || asr;
  return manual.find(t => /^pt/.test(t.languageCode)) || manual.find(t => /^en/.test(t.languageCode)) || manual[0] || tracks[0];
}

async function fetchWeb(page, it) {
  const url = `https://www.youtube.com/watch?v=${it.id}`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  try { await page.getByRole('button', { name: /rejeitar tudo|reject all/i }).first().click({ timeout: 2500 }); } catch {}
  await page.waitForFunction(() => window.ytInitialPlayerResponse?.videoDetails, null, { timeout: 30000 });
  const info = await page.evaluate(() => {
    const p = window.ytInitialPlayerResponse;
    return {
      vd: p.videoDetails,
      tracks: p.captions?.playerCaptionsTracklistRenderer?.captionTracks || [],
    };
  });
  const out = { vd: info.vd, trackList: info.tracks.map(t => ({ lang: t.languageCode, kind: t.kind || 'manual', name: t.name?.simpleText })) };
  const track = pickTrack(info.tracks);
  if (!track) return { ...out, note: 'sem legendas' };
  const base = track.baseUrl.replace(/&fmt=[^&]*/, '');
  const body = await page.evaluate(async u => { const r = await fetch(u); return { status: r.status, text: await r.text() }; }, base + '&fmt=json3');
  let events = [];
  try { events = JSON.parse(body.text).events || []; } catch { return { ...out, track, note: `legenda ilegivel (HTTP ${body.status}, ${body.text.length} bytes)` }; }
  const lines = [];
  for (const ev of events) {
    if (!ev.segs) continue;
    const txt = ev.segs.map(s => s.utf8 || '').join('').replace(/\s*\n\s*/g, ' ').trim();
    if (!txt) continue;
    lines.push(`[${mmss(ev.tStartMs || 0)}] ${txt}`);
  }
  return { ...out, track, transcript: lines.join('\n'), note: lines.length ? '' : `legenda vazia (HTTP ${body.status}, ${body.text.length} bytes)` };
}

const summary = [];
let browser, page;
if (!skipWeb) {
  browser = await launch();
  const ctx = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 900 } });
  page = await ctx.newPage();
}
for (const it of items) {
  const nn = pad(it.n);
  const srcFile = path.join(book, 'fontes', `${nn}.json`);
  const prev = fs.existsSync(srcFile) ? JSON.parse(fs.readFileSync(srcFile, 'utf8')) : {};
  const rec = {
    n: it.n, id: it.id, url: `https://www.youtube.com/watch?v=${it.id}`,
    title: prev.title || it.title, channel: prev.channel || it.channel, views: prev.views ?? it.views,
    durationSeconds: prev.durationSeconds ?? null, description: prev.description ?? '',
    captionsLang: prev.captionsLang ?? null, captionsKind: prev.captionsKind ?? null,
    transcript: prev.transcript ?? '', frames: prev.frames ?? [], cover: prev.cover ?? null,
  };
  const log = { n: it.n, id: it.id };
  if (!skipWeb) {
    try {
      const w = await fetchWeb(page, it);
      const vd = w.vd;
      rec.title = vd.title || rec.title; rec.channel = vd.author || rec.channel;
      rec.views = vd.viewCount ? parseInt(vd.viewCount, 10) : rec.views;
      rec.durationSeconds = vd.lengthSeconds ? parseInt(vd.lengthSeconds, 10) : rec.durationSeconds;
      rec.description = vd.shortDescription || '';
      rec.availableCaptionTracks = w.trackList;
      rec.captionsLang = w.track?.languageCode || null;
      rec.captionsKind = w.track ? (w.track.kind === 'asr' ? 'asr' : 'manual') : null;
      rec.transcript = w.transcript || '';
      if (w.note) rec.captionsNote = w.note; else delete rec.captionsNote;
      Object.assign(log, { lang: rec.captionsLang, kind: rec.captionsKind, transcriptLen: rec.transcript.length, descLen: rec.description.length, note: w.note || '' });
    } catch (e) { log.webError = e.message.split('\n')[0]; }
  }
  if (!skipFrames) {
    const file = path.join(book, 'videos', `${nn}-${it.id}.mp4`);
    if (!fs.existsSync(file)) log.framesError = 'video nao encontrado: ' + file;
    else {
      const dur = probeDuration(file);
      if (!dur) log.framesError = 'nao consegui ler a duracao';
      else {
        const dir = path.join(book, 'frames', nn);
        fs.mkdirSync(dir, { recursive: true });
        const frames = [];
        for (let k = 0; k < nFrames; k++) {
          const t = dur * (k + 0.5) / nFrames;
          const name = `f${pad(k + 1)}.jpg`, out = path.join(dir, name);
          if ((force || !fs.existsSync(out)) && !grab(file, t, out)) { log.framesError = `falha no frame ${name}`; continue; }
          frames.push({ file: `frames/${nn}/${name}`, t: Math.round(t * 10) / 10, ts: mmss(t * 1000) });
        }
        // candidatos de capa: 85%, 90%, 95% (prato pronto costuma aparecer no fim); cover.jpg = 90%
        const cands = [];
        for (const pct of [85, 90, 95]) {
          const t = dur * pct / 100, name = `cover-${pct}.jpg`, out = path.join(dir, name);
          if ((force || !fs.existsSync(out)) && !grab(file, t, out)) continue;
          cands.push({ file: `frames/${nn}/${name}`, t: Math.round(t * 10) / 10, pct });
        }
        const cover = path.join(dir, 'cover.jpg');
        if (force || !fs.existsSync(cover)) { const c90 = path.join(dir, 'cover-90.jpg'); if (fs.existsSync(c90)) fs.copyFileSync(c90, cover); }
        rec.frames = frames;
        rec.coverCandidates = cands;
        rec.cover = fs.existsSync(cover) ? `frames/${nn}/cover.jpg` : null;
        rec.videoDurationSeconds = Math.round(dur * 10) / 10;
        log.frames = frames.length; log.videoDur = rec.videoDurationSeconds;
      }
    }
  }
  fs.writeFileSync(srcFile, JSON.stringify(rec, null, 2));
  summary.push(log);
  console.log(JSON.stringify(log));
}
if (browser) await browser.close();
fs.writeFileSync(path.join(book, 'fontes', '_resumo.json'), JSON.stringify(summary, null, 2));

// Gera os ebooks de receitas a partir de <livro>/receitas/NN.json:
//   ebooks/livro-completo.pdf      capa, introducao, sumario (com paginas), receitas por categoria/nome, creditos
//   ebooks/livro-completo.html     versao HTML autocontida (imagens em base64) para pre-visualizar
//   ebooks/receitas/NN-<slug>.pdf  um PDF por receita (mesmo layout + cabecalho com o titulo do livro)
//   Para conferir visualmente: python preview-pdf.py <pdf> <pasta> (PyMuPDF)
// Uso: node build-ebooks.mjs [pastaDoLivro] [--title "Titulo do livro"] [--subtitle "..."] [--only 1,2] [--nome livro-completo]
//        [--receitas <pasta>] [--capa <arquivo>] [--comercial [--autor "Seu Nome"]] [--idioma en] [--sem-individuais]
//   --idioma en   edicao comercial em ingles (EUA); exige --comercial e receitas ja traduzidas (receitas-en/)
//   pastaDoLivro  padrao: <projeto>/livro-de-receitas
//   --receitas    pasta (dentro do livro) com os NN.json; padrao "receitas". Os PDFs individuais vao para ebooks/<pasta>/
//   --capa        arquivo de textos da capa em ebooks/; padrao capa.json
//   --comercial   edicao para vender: NENHUM quadro de video (frames/); fotos licenciadas de fotos/ + fotos/creditos.json;
//                 sem caixa Fonte/Notas do editor (so "Nota da cozinha"), legenda de credito sob a foto, pagina de direitos,
//                 "Nota editorial" (UNICO lugar que cita o YouTube e os canais) e "Creditos das fotos" no fim.
//                 --autor tambem aparece na capa.
// Estrategia: cada secao (capa, intro, sumario, cada receita, creditos) e impressa em PDF separado pelo
// chromium; as paginas de cada PDF sao contadas e tudo e unido com pdf-lib. Assim o sumario tem numeros
// de pagina exatos, e a numeracao do rodape e carimbada depois com pdf-lib.
import fs from 'fs';
import path from 'path';
import os from 'os';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

const here = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(here, '..', '..', '..', '..');
const toUrl = p => new URL('file:///' + p.replace(/\\/g, '/')).href;
// reutiliza o launch.mjs (e o node_modules do playwright) da skill de busca/download
const { launch } = await import(toUrl(path.join(PROJECT_ROOT, '.claude/skills/youtube-receitas-playlist/scripts/launch.mjs')));

// ---------- argumentos ----------
const args = process.argv.slice(2);
let book = path.join(PROJECT_ROOT, 'livro-de-receitas');
let title = null; // padrao: "titulo" de ebooks/capa.json, senao 'As Melhores Sobremesas do YouTube'
let subtitle = null, only = null, outName = 'livro-completo', recName = 'receitas', capaName = 'capa.json', COM = false, autor = '[Seu nome]', EN = false, INDIV = true; // --nome <base>: grava <base>.pdf/.html (ex.: se livro-completo.pdf estiver aberto no leitor)
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--title') title = args[++i];
  else if (a === '--subtitle') subtitle = args[++i];
  else if (a === '--nome') outName = args[++i];
  else if (a === '--receitas') recName = args[++i];
  else if (a === '--capa') capaName = args[++i];
  else if (a === '--comercial') COM = true;
  else if (a === '--idioma') EN = args[++i] === 'en';
  else if (a === '--sem-individuais') INDIV = false;
  else if (a === '--autor') autor = args[++i]; // nome na pagina de direitos (padrao: placeholder "[Seu nome]")
  else if (a === '--only') only = args[++i].split(',').map(Number);
  else book = path.resolve(a);
}

if (EN && !COM) throw new Error('--idioma en exige --comercial');
const T = (pt, en) => EN ? en : pt; // textos fixos do livro

// ---------- dados ----------
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
const fmtViews = n => (Number(n) || 0).toLocaleString('pt-BR');

const recDir = path.join(book, recName);
const recipes = fs.readdirSync(recDir).filter(f => /^\d+\.json$/.test(f)).sort()
  .map(f => JSON.parse(fs.readFileSync(path.join(recDir, f), 'utf8')))
  .filter(r => !only || only.includes(r.n));
if (!recipes.length) throw new Error('nenhuma receita encontrada em ' + recDir);
// ebooks/capa.json: array de numeros (mosaico antigo) ou objeto
//   { "receitas": [...], "titulo": "...", "subtitulo": "...", "chamada": "Livro de receitas", "rodape": "Doces · Bolos · Sobremesas" }
const capaFile = path.join(book, 'ebooks', capaName);
if (!fs.existsSync(capaFile) && capaName !== 'capa.json') throw new Error('arquivo de capa nao encontrado: ' + capaFile);
const capaCfg = (() => { if (!fs.existsSync(capaFile)) return {}; const j = JSON.parse(fs.readFileSync(capaFile, 'utf8')); return Array.isArray(j) ? { receitas: j } : j; })();
title ??= capaCfg.titulo || 'As Melhores Sobremesas do YouTube';
subtitle ??= capaCfg.subtitulo || `${recipes.length} receitas dos vídeos mais vistos`;
const kicker = capaCfg.chamada || 'Livro de receitas';
const rodape = capaCfg.rodape || 'Doces · Bolos · Sobremesas';
// o numero no subtitulo ("12 sobremesas...") tem de bater com as receitas que serao geradas
{ const m = /\b(\d+)\b/.exec(subtitle); if (m && Number(m[1]) !== recipes.length) console.warn(`AVISO: o subtitulo diz ${m[1]} mas serao geradas ${recipes.length} receitas (${only ? '--only ativo' : recName}).`); }
// edicao comercial: creditos das fotos licenciadas (fotos/creditos.json, por numero da receita)
const creditos = new Map();
if (COM) {
  const cf = path.join(book, 'fotos', 'creditos.json');
  if (!fs.existsSync(cf)) throw new Error('--comercial exige ' + cf);
  for (const c of JSON.parse(fs.readFileSync(cf, 'utf8'))) creditos.set(c.n, c);
  for (const r of recipes) if (!creditos.has(r.n)) throw new Error('receita ' + r.n + ' sem credito em fotos/creditos.json');
}

// ---------- assets do design (pasta ../assets): fontes OFL embutidas, arte da capa e ilustracao ----------
const ASSETS = path.join(here, '..', 'assets');
const asset = (f, mime) => { const p = path.join(ASSETS, f); return fs.existsSync(p) ? `data:${mime};base64,${fs.readFileSync(p).toString('base64')}` : null; };
const fontFace = (fam, f, extra = '') => { const u = asset(f, 'font/ttf'); return u ? `@font-face{font-family:"${fam}";src:url(${u}) format("truetype");${extra}}` : ''; };
const FONT_CSS = fontFace('Great Vibes', 'GreatVibes-Regular.ttf')
  + fontFace('Cormorant Garamond', 'CormorantGaramond.ttf', 'font-weight:300 700;')
  + fontFace('Cormorant Garamond', 'CormorantGaramond-Italic.ttf', 'font-style:italic;font-weight:300 700;');
const ARTE_CAPA = asset('capa-arte.jpg', 'image/jpeg');
const ILUSTRACAO = asset('ilustracao.png', 'image/png');
// ornamento (batedor) usado sob os titulos das paginas
const ORN = `<div class="orn"><svg viewBox="-128 -40 250 80" width="34mm" height="10.9mm"><g transform="rotate(-4)"><rect x="10" y="-11" width="105" height="22" rx="11" fill="#d9b27c" stroke="#9a7246" stroke-width="1.5"/><rect x="-6" y="-8" width="20" height="16" rx="3" fill="#d4d6d8" stroke="#8c8f92" stroke-width="1.2"/><g fill="none" stroke="#868b90" stroke-width="2.6" stroke-linecap="round"><path d="M-4 0 C-40 -34 -115 -30 -118 0 C-115 30 -40 34 -4 0"/><path d="M-4 0 C-40 -20 -112 -18 -114 0 C-112 18 -40 20 -4 0"/><path d="M-4 0 C-40 -7 -108 -6 -110 0 C-108 6 -40 7 -4 0"/></g></g></svg></div>`;

// edicao comercial: fotos grandes (ate 3840 px) sao reduzidas a 2400 px de largura (ffmpeg) so para o PDF, para o arquivo
// final fique em ~9 MB (em vez de ~17 MB); o original em fotos/ nao e alterado. Sem ffmpeg, usa o original.
const FFMPEG = process.env.FFMPEG || (fs.existsSync(path.join(PROJECT_ROOT, 'node_modules/ffmpeg-static/ffmpeg.exe')) ? path.join(PROJECT_ROOT, 'node_modules/ffmpeg-static/ffmpeg.exe') : 'ffmpeg');
function downscaled(f) {
  const tmp = path.join(os.tmpdir(), `ebook-foto-${path.basename(f)}`);
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', '-i', f, '-vf', "scale='min(2400,iw)':-2", '-q:v', '3', tmp], { encoding: 'utf8' });
  if (r.status === 0 && fs.existsSync(tmp)) { const b = fs.readFileSync(tmp); fs.unlinkSync(tmp); if (b.length < fs.statSync(f).size) return b; }
  return fs.readFileSync(f);
}
const imgCache = new Map();
function img(rel) {
  if (!rel) return null;
  if (COM && /(^|[\\/])frames[\\/]/.test(rel)) throw new Error('edicao comercial nao pode usar quadros de video: ' + rel);
  if (imgCache.has(rel)) return imgCache.get(rel);
  const f = path.join(book, rel);
  let uri = null;
  if (fs.existsSync(f)) uri = 'data:image/jpeg;base64,' + (COM ? downscaled(f) : fs.readFileSync(f)).toString('base64');
  else console.warn('AVISO: imagem nao encontrada: ' + rel);
  imgCache.set(rel, uri);
  return uri;
}

// ordem do livro: categoria, depois nome (pt-BR)
const cmp = (a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });
const ordered = [...recipes].sort((a, b) => cmp(a.categoria, b.categoria) || cmp(a.nome, b.nome));

// ---------- CSS ----------
const CSS = FONT_CSS + `
@page { size: A4; margin: 0; }
:root { --cream:#f6efdc; --cream2:#efe4c8; --paper:#fbf6ea; --line:#e2d3b2; --ink:#4a3725; --muted:#8a755c; --accent:#a98140; --accent2:#87642f;
  --rose:#e29ea7; --rose2:#f7e4e1; --script:"Great Vibes","Brush Script MT",cursive; --serif:"Cormorant Garamond",Georgia,"Times New Roman",serif; }
* { box-sizing: border-box; }
html { background: var(--cream); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; background: var(--cream); color: var(--ink); font: 10pt/1.5 "Segoe UI","Helvetica Neue",Arial,sans-serif; }
h1,h2,h3,.serif { font-family: var(--serif); font-weight: 600; color: var(--ink); margin: 0; }
a { color: var(--accent2); text-decoration: none; }
.sec { break-before: page; display: flow-root; }
.sec:first-child { break-before: auto; }
/* margem simulada: o chromium recorta o conteudo na area da margem do @page, entao a pagina usa margin 0
   (permite sangrar a arte da capa e pintar o fundo creme) e o padding se repete em cada pagina via clone */
.flow { padding: 15mm 16mm 19mm; -webkit-box-decoration-break: clone; box-decoration-break: clone; }

/* capa */
.cover { height: 297mm; position: relative; overflow: hidden; background-color: var(--cream); background-size: 100% 100%; text-align: center; color: var(--accent); }
.cover .kicker { position: absolute; left: 0; right: 0; top: 36mm; font: 600 13pt var(--serif); letter-spacing: .42em; text-transform: uppercase; padding-left: .42em; }
.cover .kline { position: absolute; left: 0; right: 0; top: 48.2mm; display: flex; align-items: center; justify-content: center; gap: 3mm; }
.cover .kline i { width: 20mm; height: 0; border-top: .35mm solid var(--accent); opacity: .8; }
.cover .kline b { width: 2.3mm; height: 2.3mm; background: var(--accent); transform: rotate(45deg); }
.cover .tbox { position: absolute; left: 14mm; right: 14mm; top: 54mm; height: 76mm; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; }
.cover h1 { font-family: var(--script); font-weight: 400; line-height: 1; color: var(--accent); margin: 0 0 7mm; text-wrap: balance; }
.cover .sub { font: italic 500 27pt/1.12 var(--serif); color: var(--accent2); max-width: 125mm; text-wrap: balance; }
.cover .foot { position: absolute; left: 0; right: 0; bottom: 11mm; font: 600 10pt var(--serif); letter-spacing: .38em; text-transform: uppercase; padding-left: .38em; opacity: .9; }
.cover .foot .arc { display: block; width: 20mm; height: 3mm; margin: 0 auto 3mm; border-top: .3mm solid var(--accent); border-radius: 50% 50% 0 0; opacity: .8; }

/* paginas de texto (introducao, sumario, creditos) */
.eyebrow { font: 600 10pt var(--serif); letter-spacing: .34em; text-transform: uppercase; color: var(--accent); text-align: center; margin-bottom: 1mm; }
.page-title { font-family: var(--script); font-weight: 400; font-size: 50pt; line-height: 1.05; color: var(--accent); text-align: center; margin: 0; }
.orn { text-align: center; margin: 0 0 7mm; line-height: 0; }
.intro p { font-size: 10.8pt; line-height: 1.7; margin: 0 0 4.2mm; }
.intro p.lead { font: italic 500 16pt/1.45 var(--serif); color: var(--accent2); text-align: center; margin: 0 6mm 6mm; }
.intro .medidas { margin-top: 7mm; }
.intro .mgrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
.intro .mgrid div { background: var(--paper); border: 1px solid var(--line); padding: 3mm 4mm; font-size: 10pt; border-radius: 2.5mm; }
.intro .mgrid b { display: block; font: 700 8pt var(--serif); letter-spacing: .14em; text-transform: uppercase; color: var(--accent); margin-bottom: .5mm; }
.intro .note { margin-top: 7mm; padding: 5mm 6mm; background: var(--rose2); border-left: 3px solid var(--rose); border-radius: 0 2.5mm 2.5mm 0; font-size: 9.5pt; line-height: 1.6; }
.toc-cat { font: italic 600 17pt var(--serif); color: var(--accent2); margin: 7mm 0 2mm; padding-bottom: 1mm; border-bottom: 1px solid var(--line); break-after: avoid; }
.toc-cat:first-of-type { margin-top: 0; }
.toc-item { display: flex; align-items: baseline; gap: 2mm; padding: 1.3mm 0; font-size: 10.5pt; break-inside: avoid; }
.toc-item .nm { flex: 0 1 auto; color: var(--ink); }
.toc-item .by { font: italic 500 10pt var(--serif); color: var(--muted); white-space: nowrap; }
.toc-item .dots { flex: 1 1 auto; border-bottom: 1.5px dotted #cdb88f; transform: translateY(-2px); min-width: 8mm; }
.toc-item .pg { font: 700 12pt var(--serif); color: var(--accent); min-width: 7mm; text-align: right; }
.vinheta { margin-top: 5mm; text-align: center; break-inside: avoid; }
.vinheta img { width: 74mm; }
.credits table { width: 100%; border-collapse: collapse; font-size: 8.4pt; }
.credits .by { font-size: 8pt; color: var(--muted); }
.credits th { text-align: left; font-size: 7.5pt; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); padding: 0 2mm 2mm 0; border-bottom: 1.5px solid var(--accent); }
.credits td { padding: 1.5mm 2mm 1.5mm 0; line-height: 1.4; border-bottom: 1px solid var(--line); vertical-align: top; }
.credits tr { break-inside: avoid; }
.credits td.n { font: 700 12pt var(--serif); color: var(--accent); width: 7mm; }
.credits a.u { font-size: 8pt; word-break: break-all; }
.credits .legal { margin-top: 5mm; font-size: 8.5pt; color: var(--muted); line-height: 1.6; }

/* densidade: receitas longas sobem de nivel (foto menor, texto um pouco mais compacto) para caber em menos paginas */
.d1 .strip .row div { height: 34mm; }
.d2 .strip .row div, .d3 .strip .row div { height: 28mm; }
.d2 .steps li, .d3 .steps li { font-size: 9.1pt; line-height: 1.42; padding-bottom: 2mm; }
.d2 .ing li, .d3 .ing li { font-size: 8.6pt; padding-bottom: 1mm; }
.d2 .resumo, .d3 .resumo { font-size: 12pt; line-height: 1.45; margin-bottom: 5mm; }
.d2 .r-title, .d3 .r-title { font-size: 25pt; }
.d3 .steps li { font-size: 8.7pt; padding-bottom: 1.5mm; }
.d3 .dicas li { font-size: 8.6pt; margin-bottom: 1mm; }
.d3 .strip .row div { height: 24mm; }
.d2 .strip, .d3 .strip { margin-bottom: 4mm; }
.d2 .notas, .d3 .notas { font-size: 7.4pt; }

/* receita */
.hdr { height: 12mm; margin: 0 16mm; border-bottom: 1px solid var(--line); color: var(--muted); display: flex; align-items: center; justify-content: space-between; font: 600 8.5pt var(--serif); letter-spacing: .2em; text-transform: uppercase; }
.hdr b { font: italic 600 12pt var(--serif); letter-spacing: .02em; text-transform: none; color: var(--accent); }
.hero { margin: 12mm 16mm 0; border-radius: 3mm; position: relative; overflow: hidden; background: var(--cream2); box-shadow: 0 0 0 .3mm var(--line); }
.hdr + .hero { margin-top: 6mm; }
.hero img { width: 100%; height: 100%; object-fit: cover; display: block; }
.hero .chip { position: absolute; left: 5mm; bottom: 5mm; background: var(--cream); color: var(--accent2); font: 700 9pt var(--serif); letter-spacing: .24em; text-transform: uppercase; padding: 1.6mm 5mm 1.4mm; border-radius: 10mm; box-shadow: 0 0 0 .3mm var(--accent); }
.recipe .flow { padding-top: 9mm; }
.r-title { font-size: 30pt; line-height: 1.05; margin: 0 0 4mm; }
.meta { display: grid; grid-template-columns: 1.15fr .8fr 1.35fr .7fr; border-top: 1.5px solid var(--accent); border-bottom: 1px solid var(--line); margin-bottom: 5mm; break-inside: avoid; }
.meta > div { padding: 2.2mm 3mm 2.4mm 0; }
.meta > div + div { padding-left: 3mm; border-left: 1px solid var(--line); }
.meta .k { font: 700 7.8pt var(--serif); letter-spacing: .16em; text-transform: uppercase; color: var(--accent); }
.meta .v { font-size: 8.8pt; line-height: 1.35; margin-top: .6mm; }
.resumo { font: italic 500 13pt/1.5 var(--serif); color: #6b5038; margin: 0 0 6mm; }
.cols { display: grid; grid-template-columns: 60mm 1fr; gap: 9mm; align-items: start; margin-bottom: 6mm; }
.h-sec { font-family: var(--script); font-size: 25pt; font-weight: 400; line-height: 1.15; color: var(--accent); padding-bottom: .6mm; margin-bottom: 3mm; border-bottom: 1px solid var(--line); break-after: avoid; }
.ing { background: var(--paper); border: 1px solid var(--line); padding: 4mm 5mm 3mm; border-radius: 3mm; }
.ing .h-sec { margin-top: 0; }
.grp { break-inside: avoid; margin-bottom: 3.5mm; }
.grp h4 { margin: 0 0 1.4mm; font: 700 8.6pt var(--serif); letter-spacing: .16em; text-transform: uppercase; color: var(--accent2); break-after: avoid; }
.ing ul { list-style: none; padding: 0; margin: 0; }
.ing li { position: relative; padding: 0 0 1.4mm 4mm; font-size: 9pt; line-height: 1.4; break-inside: avoid; }
.ing li::before { content: ""; position: absolute; left: 0; top: 1.9mm; width: 1.6mm; height: 1.6mm; border-radius: 50%; background: var(--rose); }
.steps { counter-reset: passo; }
.steps .grp { break-inside: auto; margin-bottom: 3mm; }
.steps .grp h4 { margin-bottom: 2mm; }
.steps ol { list-style: none; padding: 0; margin: 0; }
.steps li { counter-increment: passo; position: relative; padding: 0 0 2.6mm 8.5mm; font-size: 9.6pt; line-height: 1.5; break-inside: avoid; }
.steps li::before { content: counter(passo); position: absolute; left: 0; top: .1mm; width: 5.6mm; height: 5.6mm; border-radius: 50%; border: .3mm solid var(--accent); background: var(--paper); color: var(--accent2); font: 700 9pt/5.2mm var(--serif); text-align: center; }
.strip { break-inside: avoid; margin: 1mm 0 6mm; }
.strip .row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
.strip .row div { height: 40mm; border-radius: 2.5mm; background-size: cover; background-position: center; box-shadow: 0 0 0 .3mm var(--line); }
.strip .cap { font: 600 9pt var(--serif); letter-spacing: .2em; text-transform: uppercase; color: var(--accent); margin-bottom: 2mm; }
.dicas { background: var(--rose2); border-left: 3px solid var(--rose); border-radius: 0 3mm 3mm 0; padding: 3mm 5mm 2.5mm; margin-bottom: 5mm; break-inside: avoid; }
.dicas .h-sec { font-size: 22pt; border: 0; padding: 0; margin-bottom: 1mm; }
.dicas ul { margin: 0; padding-left: 4.5mm; }
.dicas li { font-size: 9.2pt; line-height: 1.5; margin-bottom: 1.6mm; }
.dicas li::marker { color: var(--rose); }
.fonte { border: 1px solid var(--line); border-radius: 2.5mm; padding: 3mm 4mm; font-size: 8.2pt; line-height: 1.5; margin-bottom: 4mm; break-inside: avoid; background: var(--paper); }
.fonte b { font: 700 8pt var(--serif); letter-spacing: .18em; text-transform: uppercase; color: var(--accent); display: block; margin-bottom: 1mm; }
.fonte .u { word-break: break-all; }
.notas { border: 1px dashed #cdb88f; border-radius: 2.5mm; padding: 3mm 4mm; font-size: 7.8pt; line-height: 1.5; color: var(--muted); break-inside: avoid; }
.notas b { font: 700 8pt var(--serif); letter-spacing: .18em; text-transform: uppercase; display: block; margin-bottom: 1mm; color: var(--muted); }

/* edicao comercial */
.foto-cred { margin: 1.4mm 16mm 0; font: italic 500 7.4pt/1.35 var(--serif); color: var(--muted); text-align: right; word-break: break-word; }
.foto-cred .lic { display: block; font-size: 6.2pt; opacity: .85; }
/* 14mm no topo de todas as paginas; na primeira, a margem negativa aproxima o titulo da foto */
.com .flow { padding-top: 14mm; }
.com .r-title { margin-top: -9mm; }
.com .ing { -webkit-box-decoration-break: clone; box-decoration-break: clone; }
.com.credits .page-title { font-size: 38pt; }
.com.credits .orn { margin-bottom: 3mm; }
.com.credits table { font-size: 7.8pt; }
.com.credits td { padding: 1mm 2mm 1mm 0; line-height: 1.35; }
.com.credits .by, .com.credits a.u { font-size: 7pt; }
.com.credits .legal { margin-top: 3mm; font-size: 7.6pt; line-height: 1.5; }
.nota-cozinha { background: var(--paper); border: 1px solid var(--line); border-left: 3px solid var(--accent); border-radius: 0 2.5mm 2.5mm 0; padding: 2.6mm 4mm; font-size: 8.6pt; line-height: 1.5; margin-bottom: 3.5mm; break-inside: avoid; }
.nota-cozinha b { font: 700 8pt var(--serif); letter-spacing: .18em; text-transform: uppercase; color: var(--accent); display: block; margin-bottom: .6mm; }
.cover .brand { position: absolute; left: 0; right: 0; bottom: 24mm; font: 600 13pt var(--serif); font-variant: small-caps; letter-spacing: .2em; padding-left: .2em; color: var(--accent2); }
.copy .flow { min-height: 297mm; display: flex; flex-direction: column; justify-content: flex-end; padding-bottom: 30mm; }
.copy .txt { font-size: 8.8pt; line-height: 1.65; color: var(--muted); max-width: 120mm; }
.copy .txt p { margin: 0 0 3.2mm; }
.copy .txt b { color: var(--ink); }
.copy .tt { font: 600 20pt var(--serif); color: var(--accent2); margin-bottom: 1mm; }
.copy .st { font: italic 500 12pt var(--serif); color: var(--muted); margin-bottom: 8mm; }
.copy .autor { color: var(--ink); font-size: 10pt; }
.insp-list .row { display: flex; align-items: baseline; gap: 2.5mm; padding: 2.6mm 0; border-bottom: 1px solid var(--line); break-inside: avoid; }
.insp-list .n { font: 700 13pt var(--serif); color: var(--accent); min-width: 8mm; }
.insp-list .nm { font-size: 10.5pt; }
.insp-list .ch { margin-left: auto; font: italic 500 10.5pt var(--serif); color: var(--muted); text-align: right; }
.insp-note { margin: 5mm 0 3mm; font-size: 9pt; line-height: 1.6; color: var(--muted); }
`;

const doc = (body, extra = '') => `<!doctype html><html lang="${T('pt-BR', 'en-US')}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}${extra}</style></head><body>${body}</body></html>`;

// altura da foto de abertura: receitas longas tentam alturas menores ate caberem em menos paginas
const HERO_MM = [86, 72, 58, 46]; // indice = nivel de densidade (classes .d0 a .d3 no CSS)

// ---------- secoes ----------
function coverHtml() {
  // capa no estilo "livro de receitas ilustrado": fundo creme com ilustracao em aquarela (assets/capa-arte.jpg),
  // titulo em letra cursiva dourada e subtitulo em serifa italica; textos vem de --title/--subtitle ou de ebooks/capa.json
  const pt = Math.min(120, Math.round(1320 / Math.max(11, title.length)));
  return `<section class="sec cover" style="${ARTE_CAPA ? `background-image:url(${ARTE_CAPA})` : ''}">
    <div class="kicker">${esc(kicker)}</div><div class="kline"><i></i><b></b><i></i></div>
    <div class="tbox"><h1 style="font-size:${pt}pt">${esc(title)}</h1><div class="sub">${esc(subtitle)}</div></div>
    ${COM && autor !== '[Seu nome]' ? `<div class="brand">${esc(autor)}</div>` : ''}
    <div class="foot"><span class="arc"></span>${esc(rodape)}</div></section>`;
}

function copyHtml() {
  if (EN) return `<section class="sec copy"><div class="flow"><div class="txt">
    <div class="tt">${esc(title)}</div><div class="st">${esc(subtitle)}</div>
    <p>&copy; ${new Date().getFullYear()} ${esc(autor)}. All rights reserved in the text and design. The photographs belong to their authors and are used under the licenses listed in the photo credits.</p>
    <p class="autor"><b>Written and published by:</b> ${esc(autor)}</p>
    <p>The recipes in this book were written and organized for everyday home cooking. Any trademarks mentioned belong to their respective owners.</p>
    <p>Ovens, pans, and ingredients vary: use times and temperatures as a guide and trust the look and texture of the dessert. This book is not a substitute for advice from a dietitian or doctor. Many recipes contain milk, eggs, wheat, or nuts, so check every label if you have allergies or dietary restrictions.</p>
    <p>Type: Cormorant Garamond and Great Vibes (SIL Open Font License 1.1).</p>
    <p>Digital edition &middot; ${new Date().getFullYear()}. No part of this file may be reproduced or resold without permission.</p>
  </div></div></section>`;
  return `<section class="sec copy"><div class="flow"><div class="txt">
    <div class="tt">${esc(title)}</div><div class="st">${esc(subtitle)}</div>
    <p>&copy; ${new Date().getFullYear()} ${esc(autor)}. Todos os direitos reservados sobre o texto e o projeto gráfico. As fotografias pertencem aos seus autores e são usadas sob as licenças indicadas nos créditos.</p>
    <p class="autor"><b>Autoria e edição:</b> ${esc(autor)}</p>
    <p>As receitas deste livro foram escritas e organizadas para o dia a dia da cozinha de casa. As marcas eventualmente citadas pertencem aos respectivos titulares.</p>
    <p>Fornos, panelas e ingredientes variam: use tempos e temperaturas como referência e confie no ponto do doce. Esta obra não substitui orientação de nutricionista ou médico; confira os ingredientes em caso de alergias e restrições alimentares.</p>
    <p>Tipografia: Cormorant Garamond e Great Vibes (SIL Open Font License 1.1).</p>
    <p>Edição digital &middot; ${new Date().getFullYear()}. Proibida a reprodução ou a revenda do arquivo sem autorização.</p>
  </div></div></section>`;
}

function introHtml() {
  if (COM) return introComHtml();
  const canais = [...new Set(ordered.map(r => r.canal))];
  return `<section class="sec intro"><div class="flow"><div class="eyebrow">Antes de começar</div><h2 class="page-title">Introdução</h2>${ORN}
    <p class="lead">Doces que já adoçaram milhões de telas, agora na sua cozinha, com passo a passo escrito e do jeito brasileiro de medir.</p>
    <p>Este livro reúne ${recipes.length} sobremesas escolhidas entre vídeos de receitas muito assistidos no YouTube. Cada receita foi adaptada a partir da descrição do vídeo indicado, das imagens do próprio vídeo e da transcrição da narração: os ingredientes e os passos foram reescritos em português, com xícaras, colheres e gramas, e acompanham imagens extraídas do próprio vídeo.</p>
    <p>Todo o crédito é dos criadores. Ao final de cada receita há uma caixa <b>Fonte</b> com o canal, o título do vídeo, o número de visualizações e o link para assistir ao original, e a última página do livro traz a lista completa de ${ordered.length === 1 ? 'vídeo' : 'vídeos'} e canais: ${esc(canais.join(', '))}.</p>
    <p>As receitas estão organizadas por categoria e, dentro de cada uma, em ordem alfabética. O sumário mostra a página de cada uma.</p>
    <div class="medidas"><div class="h-sec">Medidas caseiras usadas</div><div class="mgrid"><div><b>1 xícara (chá)</b>240 ml</div><div><b>1 colher de sopa</b>15 ml</div><div><b>1 colher de sobremesa</b>10 ml</div><div><b>1 colher de chá</b>5 ml</div><div><b>1 colher de café</b>2,5 ml</div><div><b>Forno médio</b>180 °C</div></div></div>
    <div class="note"><b>Sobre as quantidades.</b> Quando o vídeo não informa uma medida ou um tempo e foi preciso estimá-lo, isso vem declarado na caixa discreta <i>Notas do editor</i> da própria receita. Fornos variam: use os tempos como referência e confie no ponto do doce. Para a receita exata do autor, o vídeo original é a melhor fonte.</div></div></section>`;
}

function introComHtml() {
  if (EN) return `<section class="sec intro"><div class="flow"><div class="eyebrow">Before you begin</div><h2 class="page-title">Introduction</h2>${ORN}
    <p class="lead">In Brazil, a confeitaria is the neighborhood pastry shop. This book brings a little of it to your kitchen.</p>
    <p>Here are ${recipes.length} desserts that Brazilian home cooks come back to again and again. Some were born in Brazil, like brigadeiros, pudim, and pavê. Others, like cheesecake and apple cake, came from elsewhere and found a place at the table.</p>
    <p>Read each recipe through before you start and set out the ingredients. They are grouped by stage, followed by short steps and tips. When a detail deserves attention, look for the <i>Kitchen note</i>. Recipes are arranged by category, then alphabetically.</p>
    <div class="medidas"><div class="h-sec">Measures</div><div class="mgrid"><div><b>1 cup</b>240 ml</div><div><b>1 tablespoon</b>15 ml</div><div><b>1 teaspoon</b>5 ml</div><div><b>1 stick of butter</b>8 tbsp (113 g)</div><div><b>1 ounce</b>28 g</div><div><b>Moderate oven</b>350°F (180°C)</div></div></div>
    <div class="medidas"><div class="h-sec">The Brazilian pantry</div>
    <p><b>Table cream (media crema)</b> is a mild, shelf-stable cream sold in cans or cartons, usually with the Hispanic foods. It does not whip. <b>Maria cookies</b> are plain, crisp cookies found in the same aisle; graham crackers or other plain cookies can stand in. <b>Chocolate powder</b> is sweetened cocoa, like the mix for chocolate milk. <b>Sweetened condensed milk</b> is the heart of Brazilian sweets. Do not swap in evaporated milk.</p></div>
    <div class="note"><b>About conversions.</b> These recipes were first written in metric and Brazilian measures. Cup amounts are rounded, so when a weight is given, a kitchen scale is the most accurate choice.</div></div></section>`;
  return `<section class="sec intro"><div class="flow"><div class="eyebrow">Antes de começar</div><h2 class="page-title">Introdução</h2>${ORN}
    <p class="lead">Doces que conquistam à primeira colherada, para quem gosta de cozinhar com calma e sem complicação.</p>
    <p>Este livro reúne ${recipes.length} sobremesas que nunca saem de moda, do pudim ao brigadeiro, passando por bolos, tortas e gelados. São receitas para o lanche da tarde, o almoço de domingo e aquela visita que chega sem avisar.</p>
    <p>Antes de começar, leia a receita até o fim e separe os ingredientes. Eles aparecem agrupados por etapa, seguidos de passos curtos, rendimento, tempos, dificuldade e dicas para dar certo. Quando um detalhe merece atenção, ele vem na caixa <i>Nota da cozinha</i>.</p>
    <p>As receitas estão organizadas por categoria e, dentro de cada uma, em ordem alfabética. O sumário mostra a página de cada uma.</p>
    <div class="medidas"><div class="h-sec">Medidas caseiras usadas</div><div class="mgrid"><div><b>1 xícara (chá)</b>240 ml</div><div><b>1 colher de sopa</b>15 ml</div><div><b>1 colher de sobremesa</b>10 ml</div><div><b>1 colher de chá</b>5 ml</div><div><b>1 colher de café</b>2,5 ml</div><div><b>Forno médio</b>180 °C</div></div></div>
    <div class="note"><b>Sobre o ponto do doce.</b> Fornos, fogões e geladeiras são diferentes. Use os tempos como referência e confie no que você vê: a cor, a textura e o cheiro dizem mais que o relógio. Boas receitas e bom apetite!</div></div></section>`;
}

function tocHtml(pages, vinheta = true) {
  let out = '', cat = null;
  for (const r of ordered) {
    if (r.categoria !== cat) { cat = r.categoria; out += `<div class="toc-cat">${esc(cat)}</div>`; }
    out += `<div class="toc-item"><span class="nm">${esc(r.nome)}</span>${COM ? '' : `<span class="by">${esc(r.canal)}</span>`}<span class="dots"></span><span class="pg">${pages ? pages.get(r.n) : ''}</span></div>`;
  }
  return `<section class="sec toc"><div class="flow"><div class="eyebrow">${T('Neste livro', 'In this book')}</div><h2 class="page-title">${T('Sumário', 'Contents')}</h2>${ORN}${out}${ILUSTRACAO && vinheta ? `<div class="vinheta"><img src="${ILUSTRACAO}" alt=""></div>` : ''}</div></section>`;
}

function creditsHtml() {
  if (COM) return fotoCreditsHtml();
  const rows = ordered.map((r, i) => `<tr><td class="n">${i + 1}</td><td><b>${esc(r.nome)}</b><br>${esc(r.tituloVideo)}<br><span class="by">Canal ${esc(r.canal)} &middot; ${fmtViews(r.visualizacoes)} visualizações &middot; </span><a class="u" href="${esc(r.url)}">${esc(r.url)}</a></td></tr>`).join('');
  return `<section class="sec credits"><div class="flow"><div class="eyebrow">Fontes</div><h2 class="page-title">Créditos</h2>${ORN}
    <table><tbody>${rows}</tbody></table>
    <p class="legal">As receitas deste livro foram adaptadas dos vídeos acima, com texto reescrito e imagens extraídas deles apenas para ilustrar o passo a passo. Os vídeos e suas marcas pertencem aos respectivos canais; assista aos originais e inscreva-se para apoiar os criadores. Visualizações conforme consultadas na época da elaboração do livro.</p></div></section>`;
}

// legenda de credito da foto (edicao comercial); no PDF individual inclui tambem os links exigidos pelas licencas CC
const fotoAutor = c => String(c.autor || '').split(' / ')[0].trim();
const fotoIlustrativa = c => /^semelhante/i.test(c.obs || '');
function fotoCredHtml(r, withLinks) {
  const c = creditos.get(r.n);
  if (!c) return '';
  const lic = withLinks ? `<span class="lic">Licença: <a href="${esc(c.licencaUrl)}">${esc(c.licencaUrl)}</a> &middot; <a href="${esc(c.url)}">${esc(c.url)}</a></span>` : '';
  return `<div class="foto-cred">${T('Foto', 'Photo')}: ${esc(fotoAutor(c))} / ${esc(c.fonte)}, ${esc(c.licenca)}${fotoIlustrativa(c) ? T(' &middot; foto ilustrativa', ' &middot; representative photo') : ''}${lic}</div>`;
}

// unico lugar da edicao comercial que cita o YouTube e os canais
function notaEditorialHtml() {
  if (EN) return `<section class="sec insp-list"><div class="flow"><div class="eyebrow">Where they came from</div><h2 class="page-title">Editor’s Note</h2>${ORN}
    <p class="insp-note">The recipes in this book were inspired by some of the most-watched dessert recipes on Brazilian YouTube, rewritten and organized for this edition. Below is the channel that inspired each one.</p>
    ${ordered.map((r, i) => `<div class="row"><span class="n">${i + 1}</span><span class="nm">${esc(r.nome)}</span><span class="ch">${esc(r.canal)}</span></div>`).join('')}
    <p class="insp-note">Credit for the original ideas goes to the people who cook and share. Their channels are well worth a visit. Names and trademarks belong to their respective owners; this book is not affiliated with or endorsed by them.</p></div></section>`;
  const rows = ordered.map((r, i) => `<div class="row"><span class="n">${i + 1}</span><span class="nm">${esc(r.nome)}</span><span class="ch">${esc(r.canal)}</span></div>`).join('');
  return `<section class="sec insp-list"><div class="flow"><div class="eyebrow">De onde vieram</div><h2 class="page-title">Nota editorial</h2>${ORN}
    <p class="insp-note">As receitas deste livro foram inspiradas nas receitas de sobremesa mais assistidas do YouTube, reescritas e organizadas especialmente para esta edição. Abaixo, o canal que inspirou cada uma.</p>
    ${rows}
    <p class="insp-note">O mérito das ideias originais é de quem cozinha e compartilha. Vale visitar os canais e apoiar o trabalho de cada um. Os nomes e as marcas pertencem aos respectivos titulares; este livro não tem vínculo com eles nem é endossado por eles.</p></div></section>`;
}

function fotoCreditsHtml() {
  const rows = ordered.map((r, i) => {
    const c = creditos.get(r.n);
    return `<tr><td class="n">${i + 1}</td><td><b>${esc(r.nome)}</b><br>${T('Foto', 'Photo')}: “${esc(EN ? c.tituloOriginal.replace(/\.\w+$/, '') : c.titulo)}”${fotoIlustrativa(c) ? T(' (foto ilustrativa)', ' (representative photo)') : ''}<br><span class="by">${T('Autor', 'Author')}: ${esc(c.autor)} &middot; ${T('Fonte', 'Source')}: ${esc(c.fonte)} &middot; ${T('Licença', 'License')}: ${esc(c.licenca)}</span><br><a class="u" href="${esc(c.licencaUrl)}">${esc(c.licencaUrl)}</a> &middot; <a class="u" href="${esc(c.url)}">${esc(c.url)}</a></td></tr>`;
  }).join('');
  return `<section class="sec com credits"><div class="flow"><div class="eyebrow">${T('Imagens', 'Images')}</div><h2 class="page-title">${T('Créditos das fotos', 'Photo Credits')}</h2>${ORN}
    <table><tbody>${rows}</tbody></table>
    <p class="legal">${T('Fotos usadas sem alterações além de recorte. Licenças CC BY-SA: o recorte é distribuído sob a mesma licença. As fotos marcadas como ilustrativas mostram um doce semelhante ao da receita. As fotografias pertencem aos seus autores.', 'Photos are unaltered except for cropping and resizing. CC BY-SA licenses: the cropped version is shared under the same license. Photos marked as representative show a dessert similar to the one in the recipe. The photographs belong to their authors.')}</p></div></section>`;
}

function recipeHtml(r, withHeader, level = 0) {
  const heroMm = HERO_MM[level];
  const bg = u => u ? `style="background-image:url(${u})"` : '';
  const cover = img(r.imagemCapa);
  const grupos = (r.grupos || []).map(g => `<div class="grp">${g.titulo ? `<h4>${esc(g.titulo)}</h4>` : ''}<ul>${g.ingredientes.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('');
  const passos = (r.passos || []).map(p => `<div class="grp">${p.titulo ? `<h4>${esc(p.titulo)}</h4>` : ''}<ol>${p.itens.map(i => `<li>${esc(i)}</li>`).join('')}</ol></div>`).join('');
  const steps = (r.imagensPassos || []).map(img).filter(Boolean);
  const meta = [[T('Rendimento', 'Yield'), r.rendimento], [T('Preparo', 'Prep'), r.tempoPreparo], [T('Tempo total', 'Total time'), r.tempoTotal], [T('Dificuldade', 'Difficulty'), r.dificuldade]]
    .map(([k, v]) => `<div><div class="k">${k}</div><div class="v">${esc(v || '—')}</div></div>`).join('');
  return `<section class="sec recipe${COM ? ' com' : ''} d${level}">
    ${withHeader ? `<div class="hdr"><b>${esc(title)}</b><span>Receita ${pad(r.n)}</span></div>` : ''}
    <div class="hero" style="height:${heroMm}mm">${cover ? `<img src="${cover}" alt="" style="object-position:${esc(r.capaPosicao || '50% 50%')}">` : ''}<span class="chip">${esc(r.categoria)}</span></div>${COM ? fotoCredHtml(r, withHeader) : ''}
    <div class="flow"><h2 class="r-title">${esc(r.nome)}</h2>
    <div class="meta">${meta}</div>
    <p class="resumo">${esc(r.resumo)}</p>
    <div class="cols"><div class="ing"><div class="h-sec">${T('Ingredientes', 'Ingredients')}</div>${grupos}</div><div class="steps"><div class="h-sec">${T('Modo de preparo', 'Directions')}</div>${passos}</div></div>
    ${steps.length ? `<div class="strip"><div class="cap">O passo a passo em imagens</div><div class="row">${steps.map(u => `<div ${bg(u)}></div>`).join('')}</div></div>` : ''}
    ${(r.dicas || []).length ? `<div class="dicas"><div class="h-sec">${T('Dicas', 'Tips')}</div><ul>${r.dicas.map(d => `<li>${esc(d)}</li>`).join('')}</ul></div>` : ''}
    ${COM ? `${(r.notaCozinha || '').trim() ? `<div class="nota-cozinha"><b>${T('Nota da cozinha', 'Kitchen note')}</b>${esc(r.notaCozinha)}</div>` : ''}` : `<div class="fonte"><b>Fonte</b>Canal <strong>${esc(r.canal)}</strong> &middot; vídeo “${esc(r.tituloVideo)}” &middot; ${fmtViews(r.visualizacoes)} visualizações<br><a class="u" href="${esc(r.url)}">${esc(r.url)}</a></div>
    ${r.observacoes && r.observacoes.trim() ? `<div class="notas"><b>Notas do editor</b>${esc(r.observacoes)}</div>` : ''}`}
  </div></section>`;
}

// ---------- renderizacao ----------
const outDir = path.join(book, 'ebooks');
const indivDir = path.join(outDir, recName);
if (INDIV) fs.mkdirSync(indivDir, { recursive: true });
const browser = await launch();
const page = await (await browser.newContext({ locale: 'pt-BR' })).newPage();

async function setHtml(html) {
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => Promise.all([...document.images].map(i => i.decode().catch(() => {}))));
}
async function renderRecipe(r, withHeader) {
  let best = null;
  for (let level = 0; level < HERO_MM.length; level++) {
    const buf = await renderPdf(doc(recipeHtml(r, withHeader, level)));
    const pages = await countPages(buf);
    if (!best || pages < best.pages) best = { buf, pages, level };
    if (pages <= 2) break;
  }
  return best;
}
async function renderPdf(html) {
  await setHtml(html);
  return Buffer.from(await page.pdf({ format: 'A4', printBackground: true, preferCSSPageSize: true }));
}
const countPages = async buf => (await PDFDocument.load(buf)).getPageCount();

// carimba rodape (titulo/receita a esquerda, numero a direita); pula a capa (indice 0) quando skipFirst
async function stamp(pdf, leftTextFor, firstNumber, skipFirst) { // skipFirst: true/false ou numero de paginas iniciais sem rodape
  const font = await pdf.embedFont(StandardFonts.TimesRomanItalic);
  const bold = await pdf.embedFont(StandardFonts.TimesRomanBold);
  const color = rgb(0.54, 0.46, 0.36), accent = rgb(0.66, 0.51, 0.25);
  pdf.getPages().forEach((p, i) => {
    if (i < Number(skipFirst)) return;
    const { width } = p.getSize();
    const m = 15 * 2.8346, y = 10 * 2.8346;
    p.drawLine({ start: { x: m, y: y + 11 }, end: { x: width - m, y: y + 11 }, thickness: 0.5, color: rgb(0.85, 0.77, 0.60) });
    const left = leftTextFor(i);
    if (left) p.drawText(left, { x: m, y, size: 8.5, font, color });
    const num = String(firstNumber + i);
    p.drawText(num, { x: width - m - bold.widthOfTextAtSize(num, 10), y, size: 10, font: bold, color: accent });
  });
}

// 1) receitas, uma a uma (versao do livro: sem cabecalho)
const recPdf = new Map();
for (const r of ordered) {
  recPdf.set(r.n, await renderRecipe(r, false));
}
// 2) secoes fixas
const coverBuf = await renderPdf(doc(coverHtml()));
const introBuf = await renderPdf(doc(introHtml()));
const credBuf = await renderPdf(doc(creditsHtml()));
const copyBuf = COM ? await renderPdf(doc(copyHtml())) : null;
const notaBuf = COM ? await renderPdf(doc(notaEditorialHtml())) : null;
const fixed = { cover: await countPages(coverBuf), copy: copyBuf ? await countPages(copyBuf) : 0, intro: await countPages(introBuf), nota: notaBuf ? await countPages(notaBuf) : 0, cred: await countPages(credBuf) };
// 3) sumario: o numero de paginas dele nao depende dos numeros; renderiza e conta, depois renderiza de novo com as paginas
// a ilustracao no fim do sumario so entra se couber sem criar pagina nova
let tocBuf = await renderPdf(doc(tocHtml(null, false)));
const tocPages = await countPages(tocBuf);
const tocVinheta = (await countPages(await renderPdf(doc(tocHtml(null, true))))) === tocPages;
let cursor = fixed.cover + fixed.copy + fixed.nota + fixed.intro + tocPages + 1; // numero da 1a pagina da 1a receita (1-based)
const startPage = new Map();
for (const r of ordered) { startPage.set(r.n, cursor); cursor += recPdf.get(r.n).pages; }
tocBuf = await renderPdf(doc(tocHtml(startPage, tocVinheta)));
if (await countPages(tocBuf) !== tocPages) throw new Error('o sumario mudou de tamanho');

// 4) livro completo (pdf-lib)
const book_ = await PDFDocument.create();
book_.setTitle(title); book_.setSubject(subtitle); book_.setLanguage(T('pt-BR', 'en-US')); book_.setProducer('build-ebooks.mjs'); book_.setCreator(COM ? 'build-ebooks.mjs' : 'youtube-receitas-ebook'); if (COM && autor !== '[Seu nome]') book_.setAuthor(autor);
const pageOwner = []; // por pagina: nome da receita (para o rodape) ou titulo do livro
async function append(buf, label) {
  const src = await PDFDocument.load(buf);
  const pgs = await book_.copyPages(src, src.getPageIndices());
  pgs.forEach(p => { book_.addPage(p); pageOwner.push(label); });
}
await append(coverBuf, '');
if (COM) { await append(copyBuf, ''); await append(notaBuf, title); }
await append(introBuf, title); await append(tocBuf, title);
for (const r of ordered) await append(recPdf.get(r.n).buf, `${r.categoria}  |  ${r.nome}`);
await append(credBuf, title);
await stamp(book_, i => pageOwner[i], 1, COM ? fixed.cover + fixed.copy : 1);
const bookBytes = await book_.save();
fs.writeFileSync(path.join(outDir, outName + '.pdf'), bookBytes);

// 5) HTML autocontido do livro completo
const fullHtml = doc(coverHtml() + (COM ? copyHtml() + notaEditorialHtml() : '') + introHtml() + tocHtml(startPage, tocVinheta) + ordered.map(r => recipeHtml(r, false, recPdf.get(r.n).level)).join('') + creditsHtml(),
  `@media screen{ html,body{ background:#e6dcc4 } .sec{ background:var(--cream); width:210mm; min-height:297mm; margin:8mm auto; box-shadow:0 2px 14px rgba(0,0,0,.25) } }`);
fs.writeFileSync(path.join(outDir, outName + '.html'), fullHtml);

// 6) PDFs individuais (com cabecalho do livro)
const individual = [];
for (const r of INDIV ? [...recipes].sort((a, b) => a.n - b.n) : []) {
  const { buf } = await renderRecipe(r, true);
  const pdf = await PDFDocument.load(buf);
  pdf.setTitle(`${r.nome} — ${title}`); if (COM && autor !== '[Seu nome]') pdf.setAuthor(autor); pdf.setLanguage(T('pt-BR', 'en-US'));
  await stamp(pdf, () => `${title}  |  ${r.nome}`, 1, false);
  const file = path.join(indivDir, `${pad(r.n)}-${slugify(r.nome)}.pdf`);
  const bytes = await pdf.save();
  fs.writeFileSync(file, bytes);
  individual.push({ file: path.relative(book, file), pages: pdf.getPageCount(), kb: Math.round(bytes.length / 1024) });
}

await browser.close();

console.log(JSON.stringify({
  livro: { pdf: `ebooks/${outName}.pdf`, paginas: book_.getPageCount(), kb: Math.round(bookBytes.length / 1024) },
  estrutura: { capa: fixed.cover, ...(COM ? { direitos: fixed.copy, notaEditorial: fixed.nota } : {}), intro: fixed.intro, sumario: tocPages, creditos: fixed.cred, receitas: Object.fromEntries(ordered.map(r => [pad(r.n), `p.${startPage.get(r.n)} (${recPdf.get(r.n).pages} pag)`])) },
  individuais: individual,
}, null, 1));

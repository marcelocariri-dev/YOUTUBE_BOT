// Edicao IMPRESSA (Amazon KDP, capa comum, cor premium, A4 21 x 29,7 cm) a partir do HTML da edicao comercial.
// Nao altera a edicao digital: le ebooks/<base>.html (gerado por build-ebooks.mjs --comercial) e grava em ebooks/impressa-kdp/:
//   <saida>-miolo.pdf   paginas avulsas com sangria (topo, base e lado externo), sem capa, fontes embutidas
//   <saida>-capa.pdf    contracapa + lombada + frente em uma unica pagina, com sangria nos 4 lados
// Uso: node build-kdp.mjs [pastaDoLivro] [--base confeitaria-edicao-comercial] [--capa capa-comercial.json]
//        [--contracapa contracapa-kdp.json] [--saida confeitaria] [--autor "Books of Grace"] [--pasta impressa-kdp]
// Ingles: --base confeitaria-en --capa capa-en.json --contracapa contracapa-kdp-en.json --saida confeitaria-en --pasta impressa-kdp-en
// Medidas (ajuda da KDP, conferida em 2026-12-27): sangria 0,125"; margens min. 0,375"; lombada = paginas x 0,002347";
// texto na lombada so com mais de 79 paginas; imagens >= 300 dpi; fonte >= 7 pt; linhas >= 0,75 pt; 24 a 590 paginas.
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
import { PDFDocument, rgb } from 'pdf-lib';

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '..', '..', '..', '..');
const toUrl = p => new URL('file:///' + p.replace(/\\/g, '/')).href;
const { launch } = await import(toUrl(path.join(ROOT, '.claude/skills/youtube-receitas-playlist/scripts/launch.mjs')));

const opt = { base: 'confeitaria-edicao-comercial', capa: 'capa-comercial.json', contracapa: 'contracapa-kdp.json', saida: 'confeitaria', pasta: 'impressa-kdp', autor: 'Books of Grace' };
let book = path.join(ROOT, 'livro-de-receitas');
const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) av[i].startsWith('--') ? (opt[av[i].slice(2)] = av[++i]) : (book = path.resolve(av[i]));
const eb = path.join(book, 'ebooks'), out = path.join(eb, opt.pasta);
fs.mkdirSync(out, { recursive: true });
const json = f => JSON.parse(fs.readFileSync(path.join(eb, f), 'utf8'));
const capa = json(opt.capa), contra = json(opt.contracapa);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const IN = 72, MM = 72 / 25.4, TW = 8.27 * IN, TH = 11.69 * IN, B = 0.125 * IN;
const CREAM = '#f6efdc', cream = rgb(0xf6 / 255, 0xef / 255, 0xdc / 255);
const GUTTER = 2 * MM; // desloca o conteudo para longe da lombada (interna 18 mm, externa 14 mm)
const ASSETS = path.join(here, '..', 'assets');
const b64 = (f, m) => `data:${m};base64,${fs.readFileSync(f).toString('base64')}`;
const face = (fam, f, w, st = 'normal') => `@font-face{font-family:"${fam}";src:url(${b64(path.join(ASSETS, f), 'font/ttf')}) format("truetype");font-weight:${w};font-style:${st};}`;
// instancias estaticas: a fonte variavel vira Type 3 no PDF do chromium
const FONTS = [500, 600, 700].map(w => face('Cormorant Garamond', `estaticas/CormorantGaramond-${w}.ttf`, w)).join('')
  + [500, 600].map(w => face('Cormorant Garamond', `estaticas/CormorantGaramond-${w}Italic.ttf`, w, 'italic')).join('') + face('Great Vibes', 'GreatVibes-Regular.ttf', 400);
const FFMPEG = process.env.FFMPEG || path.join(ROOT, 'node_modules/ffmpeg-static/ffmpeg.exe');
function ff(input, vf, name) {
  const o = path.join(out, name);
  const r = spawnSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...input, '-frames:v', '1', '-q:v', '2', ...vf, o], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffmpeg: ' + (r.stderr || r.error));
  const u = b64(o, name.endsWith('.png') ? 'image/png' : 'image/jpeg'); fs.unlinkSync(o); return u;
}

const browser = await launch();
const page = await (await browser.newContext({ locale: 'pt-BR' })).newPage();
const ready = () => page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(i => i.decode().catch(() => {}))); });
const pdfOf = async o => Buffer.from(await page.pdf({ printBackground: true, ...o }));

// ---------- miolo ----------
let html = fs.readFileSync(path.join(eb, opt.base + '.html'), 'utf8');
html = html.replace(/@font-face\{[^}]*\}/g, '').replace(/@media screen\{[^<]*(?=<\/style>)/, '');
const ilus = ff(['-f', 'lavfi', '-i', `color=0x${CREAM.slice(1)}:s=1100x508,format=gbrp`, '-i', path.join(ASSETS, 'ilustracao.png')], ['-filter_complex', '[0][1]overlay=format=gbrp,format=rgb24'], '_i.png');
const printCss = `${FONTS}
  .hero{margin:12mm 21.5mm 0} .foto-cred{margin:1.4mm 21.5mm 0}        /* 167 mm: a menor foto (1984 px) fica acima de 300 dpi */
  .com.credits .by,.com.credits a.u{font-size:7.2pt}                     /* fonte minima da KDP: 7 pt */
  .orn svg [stroke-width]{stroke-width:2}                                /* linhas >= 0,75 pt */
  .rosto{height:296mm;text-align:center;position:relative;color:var(--accent)}
  .rosto h1{position:absolute;left:0;right:0;top:78mm;font:400 96pt/1 var(--script);color:var(--accent)}
  .rosto .sub{position:absolute;left:40mm;right:40mm;top:124mm;font:italic 500 22pt/1.2 var(--serif);color:var(--accent2);text-wrap:balance}
  .rosto .orn{position:absolute;left:0;right:0;top:152mm}
  .rosto .brand{position:absolute;left:0;right:0;bottom:30mm;font:600 14pt var(--serif);font-variant:small-caps;letter-spacing:.2em;color:var(--accent2)}`;
await page.setContent(html, { waitUntil: 'load' });
const LANG = await page.evaluate(() => document.documentElement.lang);
const secs = await page.evaluate(({ css, ilus, t, s, a, fotos }) => {
  const st = document.createElement('style'); st.textContent = css; document.head.append(st);
  const orn = document.querySelector('.orn').outerHTML, cover = document.querySelector('.sec.cover');
  const r = document.createElement('section'); r.className = 'sec rosto';
  r.innerHTML = `<h1>${t}</h1><div class="sub">${s}</div>${orn}<div class="brand">${a}</div>`;
  cover.replaceWith(r);
  document.querySelectorAll('.vinheta img').forEach(i => { i.src = ilus; });
  const ed = [...document.querySelectorAll('.copy p')].find(p => /^(Edição digital|Digital edition)/.test(p.textContent));
  if (!ed) throw new Error('linha "Edição digital" não encontrada');
  ed.textContent = ed.textContent.replace(/^Edição digital(.*?\d{4})\..*$/, 'Edição impressa$1. Proibida a reprodução total ou parcial sem autorização.')
    .replace(/^Digital edition(.*?\d{4})\..*$/, 'Print edition$1. No part of this book may be reproduced without permission.');
  document.querySelector('.credits .legal').append(' ' + fotos);
  const all = [...document.querySelectorAll('.sec')];
  return all.map(x => x.matches('.rosto,.copy') ? '' : x.matches('.recipe') ? `${x.querySelector('.chip').textContent}  |  ${x.querySelector('.r-title').textContent}` : t);
}, { css: printCss, ilus, t: esc(capa.titulo), s: esc(capa.subtitulo), a: esc(opt.autor), fotos: contra.creditoFotos });
await ready();
const parts = [];
for (let i = 0; i < secs.length; i++) {
  await page.evaluate(k => document.querySelectorAll('.sec').forEach((x, j) => { x.style.display = j === k ? '' : 'none'; x.style.breakBefore = 'auto'; }), i);
  parts.push({ label: secs[i], buf: await pdfOf({ preferCSSPageSize: true }) });
}
const toc = await page.evaluate(() => [...document.querySelectorAll('.toc-item')].map(x => [x.querySelector('.nm').textContent, Number(x.querySelector('.pg').textContent)]));
const flat = [];
for (const p of parts) { const n = (await PDFDocument.load(p.buf)).getPageCount(); for (let k = 0; k < n; k++) flat.push({ label: p.label, buf: p.buf, k }); }
const N = flat.length;
if (N % 2 || N < 24 || N > 590) throw new Error(`numero de paginas invalido para a KDP: ${N}`);
for (const [nm, pg] of toc) if (!flat[pg - 1]?.label.endsWith(nm) || flat[pg - 1].k !== 0) throw new Error(`sumario errado: ${nm} -> ${pg}`);
// rodapes: numero sempre do lado externo
await page.setContent(`<style>${FONTS}@page{size:210mm 297mm;margin:0}*{box-sizing:border-box}body{margin:0}.p{height:297mm;position:relative;break-after:page;overflow:hidden}.p:last-child{break-after:auto}
  .f{position:absolute;left:16mm;right:16mm;bottom:11.5mm;border-top:.75pt solid #d9c499;padding-top:1.2mm;display:flex;justify-content:space-between;align-items:baseline;font:italic 500 9pt/1 "Cormorant Garamond";color:#8a755c}.f b{font:700 11pt/1 "Cormorant Garamond";color:#a98140}.v{flex-direction:row-reverse}</style>`
  + flat.map((f, i) => `<div class="p">${f.label ? `<div class="f${i % 2 ? ' v' : ''}"><span style="white-space:pre">${f.label}</span><b>${i + 1}</b></div>` : ''}</div>`).join(''));
await ready();
const foot = await PDFDocument.load(await pdfOf({ preferCSSPageSize: true }));
if (foot.getPageCount() !== N) throw new Error('rodapes fora de passo');
const miolo = await PDFDocument.create();
const meta = d => { d.setTitle(capa.titulo); d.setSubject(capa.subtitulo); d.setAuthor(opt.autor); d.setLanguage(LANG); };
meta(miolo);
const feet = await miolo.embedPdf(foot, foot.getPageIndices());
let i = 0;
for (const p of parts) {
  const src = await PDFDocument.load(p.buf);
  for (const e of await miolo.embedPdf(src, src.getPageIndices())) {
    const recto = i % 2 === 0, pg = miolo.addPage([TW + B, TH + 2 * B]);
    const x = (recto ? GUTTER : B - GUTTER) + (TW - e.width) / 2, y = B + (TH - e.height) / 2;
    pg.drawRectangle({ x: 0, y: 0, width: TW + B, height: TH + 2 * B, color: cream });
    pg.drawPage(e, { x, y }); pg.drawPage(feet[i], { x, y });
    i++;
  }
}
fs.writeFileSync(path.join(out, opt.saida + '-miolo.pdf'), await miolo.save());

// ---------- capa ----------
const SP = N * 0.002347 * IN, CW = 2 * TW + SP + 2 * B, CH = TH + 2 * B;
const X = B + TW; // inicio da lombada
const mm = pt => (pt / MM).toFixed(3) + 'mm';
// arte no tamanho exato da frente (300 dpi); as bordas sao prolongadas para a sangria e a lombada
const px = pt => Math.ceil(pt / IN * 300);
const l = px(SP), r = px(B), tb = px(B);
const arte = ff(['-i', path.join(ASSETS, 'capa-arte.jpg')], ['-vf', `scale=2484:3514,format=yuvj444p,pad=iw+${l + r}:ih+${2 * tb}:${l}:${tb},fillborders=${l}:${r}:${tb}:${tb}:mirror`], '_a.jpg');
// fundo da contracapa: mesmo creme com vinheta da arte, em 300 dpi (gradiente CSS sairia em 72 dpi); o ruido evita faixas
const g = (c, e) => `'${c}-${c - e}*clip((hypot((X-W/2)/(W/2),(Y-H*.46)/(H*.54))-.55)/.75,0,1)+random(1)*2-1'`;
const fundo = ff(['-f', 'lavfi', '-i', `color=white:s=${px(X) + 6}x${px(CH) + 2}`], ['-vf', `format=gbrp,geq=r=${g(242, 229)}:g=${g(234, 219)}:b=${g(211, 194)},format=yuvj444p`], '_b.jpg');
const foto = f => ff(['-i', path.join(book, f.arquivo)], ['-vf', `crop='min(iw,ih)':'min(iw,ih)':'(iw-min(iw,ih))*${f.x ?? .5}':'(ih-min(iw,ih))*${f.y ?? .5}',scale='min(900,iw)':-2`], '_f.jpg');
const PT = Math.min(120, Math.round(1320 / Math.max(11, capa.titulo.length)));
const capaHtml = `<!doctype html><html lang="${LANG}"><meta charset="utf-8"><style>${FONTS}
@page{size:${CW / IN}in ${CH / IN}in;margin:0}*{box-sizing:border-box;margin:0}html{-webkit-print-color-adjust:exact}
body{width:${mm(CW)};height:${mm(CH - .5)};position:relative;overflow:hidden;background:#e6dcc3;color:#a98140;--s:"Cormorant Garamond"}
.back{position:absolute;left:0;top:0;width:${mm(X + .3)};height:${mm(CH)}}
.arte{position:absolute;left:${mm(X)};top:0;width:${mm(CW - X)};height:${mm(CH)}}
.pn{position:absolute;top:${mm(B)};width:${mm(TW)};height:${mm(TH)};text-align:center}.pn>*{position:absolute;left:0;right:0}
.f{left:${mm(X + SP)}}.b{left:${mm(B)}}
.kicker{top:36mm;font:600 13pt var(--s);letter-spacing:.42em;text-transform:uppercase;padding-left:.42em}
.kl{top:48.2mm;display:flex;align-items:center;justify-content:center;gap:3mm}.kl i{width:20mm;border-top:.35mm solid #ba9a64}.kl b{width:2.3mm;height:2.3mm;background:#a98140;transform:rotate(45deg)}
.f .tbox{left:14mm;right:14mm;top:54mm;height:76mm;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}
.tbox h1{font:400 ${PT}pt/1 "Great Vibes";margin-bottom:7mm}.tbox div{font:italic 500 27pt/1.12 var(--s);color:#87642f;max-width:125mm;text-wrap:balance}
.brand{bottom:24mm;font:600 13pt var(--s);font-variant:small-caps;letter-spacing:.2em;padding-left:.2em;color:#87642f}
.foot{bottom:11mm;font:600 10pt var(--s);letter-spacing:.38em;text-transform:uppercase;padding-left:.38em;color:#a98140}
.foot i{display:block;width:20mm;height:3mm;margin:0 auto 3mm;border-top:.3mm solid #ba9a64;border-radius:50% 50% 0 0}
.b h2{top:30mm;font:400 50pt/1.05 "Great Vibes";color:#a98140}
.b .lead{left:27mm;right:27mm;top:55mm;font:italic 500 19pt/1.35 var(--s);color:#87642f;text-wrap:balance}
.b .fotos{left:21mm;right:21mm;top:84mm;display:grid;grid-template-columns:repeat(3,1fr);gap:5mm}.fotos img{width:100%;display:block;border-radius:3mm}.fotos span{display:block;margin-top:2mm;font:600 11.5pt/1.2 var(--s);color:#6b5038}
.b .txt{left:27mm;right:27mm;top:153mm;font:500 15pt/1.45 var(--s);color:#4a3725}
.b ul{left:48mm;right:24mm;top:184mm;list-style:none;padding:0;text-align:left;font:600 14.5pt/1.3 var(--s);color:#4a3725}.b li{padding:0 0 2mm 6mm;position:relative}.b li::before{content:"";position:absolute;left:0;top:2.2mm;width:2mm;height:2mm;border-radius:50%;background:#e29ea7}
.b .selo{left:21mm;right:auto;bottom:22mm;text-align:left;font:600 15pt var(--s);font-variant:small-caps;letter-spacing:.14em;color:#87642f}
</style><body><img class="back" src="${fundo}"><img class="arte" src="${arte}">
<div class="pn b"><h2>${esc(contra.titulo)}</h2><p class="lead">${esc(contra.chamada)}</p>
<div class="fotos">${contra.fotos.map(f => `<div><img src="${foto(f)}"><span>${esc(f.legenda)}</span></div>`).join('')}</div>
<p class="txt">${esc(contra.texto)}</p><ul>${contra.itens.map(t => `<li>${esc(t)}</li>`).join('')}</ul><div class="selo">${esc(opt.autor)}</div></div>
<div class="pn f"><div class="kicker">${esc(capa.chamada)}</div><div class="kl"><i></i><b></b><i></i></div><div class="tbox"><h1>${esc(capa.titulo)}</h1><div>${esc(capa.subtitulo)}</div></div><div class="brand">${esc(opt.autor)}</div><div class="foot"><i></i>${esc(capa.rodape)}</div></div></body></html>`;
await page.setContent(capaHtml, { waitUntil: 'load' }); await ready();
const cb = await PDFDocument.load(await pdfOf({ preferCSSPageSize: true }));
if (cb.getPageCount() !== 1) throw new Error('a capa passou de 1 pagina');
// o chromium arredonda o papel; remonta no tamanho exato
const cp = await PDFDocument.create(); meta(cp);
const [e] = await cp.embedPdf(cb, [0]);
cp.addPage([CW, CH]).drawPage(e, { x: 0, y: 0, width: CW, height: CH });
fs.writeFileSync(path.join(out, opt.saida + '-capa.pdf'), await cp.save());
await browser.close();
console.log(JSON.stringify({ paginas: N, miolo_pol: [(TW + B) / IN, (TH + 2 * B) / IN], capa_pol: [CW / IN, CH / IN], lombada_pol: SP / IN, lombada_mm: SP / MM }, null, 1));

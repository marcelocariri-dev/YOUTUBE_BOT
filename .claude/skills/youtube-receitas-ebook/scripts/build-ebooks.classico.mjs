// Gera os ebooks de receitas a partir de <livro>/receitas/NN.json:
//   ebooks/livro-completo.pdf      capa, introducao, sumario (com paginas), receitas por categoria/nome, creditos
//   ebooks/livro-completo.html     versao HTML autocontida (imagens em base64) para pre-visualizar
//   ebooks/receitas/NN-<slug>.pdf  um PDF por receita (mesmo layout + cabecalho com o titulo do livro)
//   Para conferir visualmente: python preview-pdf.py <pdf> <pasta> (PyMuPDF)
// Uso: node build-ebooks.mjs [pastaDoLivro] [--title "Titulo do livro"] [--subtitle "..."] [--only 1,2]
//   pastaDoLivro  padrao: <projeto>/livro-de-receitas
// Estrategia: cada secao (capa, intro, sumario, cada receita, creditos) e impressa em PDF separado pelo
// chromium; as paginas de cada PDF sao contadas e tudo e unido com pdf-lib. Assim o sumario tem numeros
// de pagina exatos, e a numeracao do rodape e carimbada depois com pdf-lib.
import fs from 'fs';
import path from 'path';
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
let title = 'As Melhores Sobremesas do YouTube';
let subtitle = null, only = null;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--title') title = args[++i];
  else if (a === '--subtitle') subtitle = args[++i];
  else if (a === '--only') only = args[++i].split(',').map(Number);
  else book = path.resolve(a);
}

// ---------- dados ----------
const pad = n => String(n).padStart(2, '0');
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slugify = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '');
const fmtViews = n => (Number(n) || 0).toLocaleString('pt-BR');

const recDir = path.join(book, 'receitas');
const recipes = fs.readdirSync(recDir).filter(f => /^\d+\.json$/.test(f)).sort()
  .map(f => JSON.parse(fs.readFileSync(path.join(recDir, f), 'utf8')))
  .filter(r => !only || only.includes(r.n));
if (!recipes.length) throw new Error('nenhuma receita encontrada em ' + recDir);
subtitle ??= `${recipes.length} receitas dos vídeos mais vistos`;

const imgCache = new Map();
function img(rel) {
  if (!rel) return null;
  if (imgCache.has(rel)) return imgCache.get(rel);
  const f = path.join(book, rel);
  let uri = null;
  if (fs.existsSync(f)) uri = 'data:image/jpeg;base64,' + fs.readFileSync(f).toString('base64');
  else console.warn('AVISO: imagem nao encontrada: ' + rel);
  imgCache.set(rel, uri);
  return uri;
}

// ordem do livro: categoria, depois nome (pt-BR)
const cmp = (a, b) => a.localeCompare(b, 'pt-BR', { sensitivity: 'base' });
const ordered = [...recipes].sort((a, b) => cmp(a.categoria, b.categoria) || cmp(a.nome, b.nome));

// ---------- CSS ----------
const CSS = `
@page { size: A4; margin: 0; }
:root { --cream:#fbf5ea; --cream2:#f3e9d6; --line:#e3d3b8; --ink:#3a2316; --muted:#7d6553; --accent:#b4532c; --accent2:#8f3d1d; }
* { box-sizing: border-box; }
html { background: var(--cream); -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { margin: 0; background: var(--cream); color: var(--ink); font: 10pt/1.5 "Segoe UI","Helvetica Neue",Arial,sans-serif; }
h1,h2,h3,.serif { font-family: "Playfair Display", Georgia, "Times New Roman", serif; font-weight: 700; color: var(--ink); margin: 0; }
a { color: var(--accent2); text-decoration: none; }
.sec { break-before: page; display: flow-root; }
.sec:first-child { break-before: auto; }
/* margem simulada: o chromium recorta o conteudo na area da margem do @page, entao a pagina usa margin 0
   (permite sangrar a foto da capa e pintar o fundo creme) e o padding se repete em cada pagina via clone */
.flow { padding: 15mm 15mm 19mm; -webkit-box-decoration-break: clone; box-decoration-break: clone; }

/* capa */
.cover { height: 297mm; position: relative; overflow: hidden; background: var(--cream); }
.mosaic { display: grid; grid-template-columns: repeat(3, 1fr); grid-template-rows: repeat(2, 78mm); gap: 2mm; }
.mosaic div { background-size: cover; background-position: center; }
.cover .band { height: 3mm; background: var(--accent); }
.cover .titlebox { padding: 20mm 22mm 0; text-align: center; }
.cover .kicker { letter-spacing: .32em; text-transform: uppercase; font-size: 9pt; color: var(--accent); }
.cover h1 { font-size: 42pt; line-height: 1.08; margin: 7mm 0 6mm; }
.cover .rule { width: 36mm; height: 2px; background: var(--accent); margin: 0 auto 6mm; }
.cover .sub { font-family: Georgia, serif; font-style: italic; font-size: 15pt; color: var(--muted); }
.cover .foot { position: absolute; left: 0; right: 0; bottom: 14mm; text-align: center; font-size: 8.5pt; letter-spacing: .12em; text-transform: uppercase; color: var(--muted); }

/* paginas de texto (introducao, sumario, creditos) */
.eyebrow { font-size: 8.5pt; letter-spacing: .28em; text-transform: uppercase; color: var(--accent); margin-bottom: 3mm; }
.page-title { font-size: 28pt; line-height: 1.1; margin-bottom: 4mm; }
.page-rule { width: 28mm; height: 2px; background: var(--accent); margin-bottom: 7mm; }
.intro p { font-size: 11pt; line-height: 1.7; margin: 0 0 4.5mm; max-width: 150mm; }
.intro p.lead { font-family: Georgia, serif; font-size: 14pt; line-height: 1.55; color: var(--accent2); font-style: italic; }
.intro .medidas { margin-top: 8mm; }
.intro .mgrid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
.intro .mgrid div { background: var(--cream2); padding: 3mm 4mm; font-size: 10pt; border-radius: 1.5mm; }
.intro .mgrid b { display: block; font-size: 7.5pt; letter-spacing: .12em; text-transform: uppercase; color: var(--accent); margin-bottom: .5mm; }
.h-sec { break-after: avoid; }
.intro .note { margin-top: 8mm; padding: 5mm 6mm; background: var(--cream2); border-left: 3px solid var(--accent); font-size: 9.5pt; line-height: 1.6; }
.toc-cat { font-family: Georgia, serif; font-size: 13pt; font-weight: 700; color: var(--accent); margin: 7mm 0 2.5mm; padding-bottom: 1.5mm; border-bottom: 1px solid var(--line); break-after: avoid; }
.toc-cat:first-of-type { margin-top: 0; }
.toc-item { display: flex; align-items: baseline; gap: 2mm; padding: 1.3mm 0; font-size: 10.5pt; break-inside: avoid; }
.toc-item .nm { flex: 0 1 auto; color: var(--ink); }
.toc-item .by { font-size: 8.5pt; color: var(--muted); white-space: nowrap; }
.toc-item .dots { flex: 1 1 auto; border-bottom: 1.5px dotted #c9b496; transform: translateY(-2px); min-width: 8mm; }
.toc-item .pg { font-family: Georgia, serif; font-weight: 700; color: var(--accent2); min-width: 7mm; text-align: right; }
.credits table { width: 100%; border-collapse: collapse; font-size: 8.4pt; }
.credits .by { font-size: 8pt; color: var(--muted); }
.credits th { text-align: left; font-size: 7.5pt; letter-spacing: .14em; text-transform: uppercase; color: var(--accent); padding: 0 2mm 2mm 0; border-bottom: 1.5px solid var(--accent); }
.credits td { padding: 1.5mm 2mm 1.5mm 0; line-height: 1.4; border-bottom: 1px solid var(--line); vertical-align: top; }
.credits tr { break-inside: avoid; }
.credits td.n { font-family: Georgia, serif; color: var(--accent2); font-weight: 700; width: 7mm; }
.credits a.u { font-size: 8pt; word-break: break-all; }
.credits .legal { margin-top: 5mm; font-size: 8.5pt; color: var(--muted); line-height: 1.6; }

/* densidade: receitas longas sobem de nivel (foto menor, texto um pouco mais compacto) para caber em menos paginas */
.d1 .strip .row div { height: 34mm; }
.d2 .strip .row div, .d3 .strip .row div { height: 28mm; }
.d2 .steps li, .d3 .steps li { font-size: 9.1pt; line-height: 1.42; padding-bottom: 2mm; }
.d2 .ing li, .d3 .ing li { font-size: 8.6pt; padding-bottom: 1mm; }
.d2 .resumo, .d3 .resumo { font-size: 10pt; line-height: 1.5; margin-bottom: 5mm; }
.d2 .r-title, .d3 .r-title { font-size: 21pt; }
.d3 .steps li { font-size: 8.7pt; padding-bottom: 1.5mm; }
.d3 .dicas li { font-size: 8.6pt; margin-bottom: 1mm; }
.d3 .strip .row div { height: 24mm; }
.d2 .strip, .d3 .strip { margin-bottom: 4mm; }
.d2 .notas, .d3 .notas { font-size: 7.4pt; }

/* receita */
.hdr { height: 11mm; background: var(--ink); color: var(--cream); display: flex; align-items: center; justify-content: space-between; padding: 0 15mm; font-size: 8pt; letter-spacing: .16em; text-transform: uppercase; }
.hdr b { font-family: Georgia, serif; letter-spacing: .06em; text-transform: none; font-size: 9.5pt; font-weight: 700; }
.hero { height: 86mm; position: relative; overflow: hidden; background: var(--cream2); }
.hero img { width: 100%; height: 100%; object-fit: cover; display: block; }
.hero .chip { position: absolute; left: 15mm; bottom: 0; background: var(--accent); color: #fff; font-size: 8pt; letter-spacing: .2em; text-transform: uppercase; padding: 2mm 5mm; }
.r-title { font-size: 24pt; line-height: 1.12; margin: 0 0 4mm; }
.meta { display: grid; grid-template-columns: 1.15fr .8fr 1.35fr .7fr; border-top: 1.5px solid var(--accent); border-bottom: 1px solid var(--line); margin-bottom: 5mm; break-inside: avoid; }
.meta > div { padding: 2.2mm 3mm 2.4mm 0; }
.meta > div + div { padding-left: 3mm; border-left: 1px solid var(--line); }
.meta .k { font-size: 6.8pt; letter-spacing: .16em; text-transform: uppercase; color: var(--accent); }
.meta .v { font-size: 8.8pt; line-height: 1.35; margin-top: .6mm; }
.resumo { font-family: Georgia, serif; font-size: 11pt; line-height: 1.6; font-style: italic; color: #5a3d2c; margin: 0 0 6.5mm; }
.cols { display: grid; grid-template-columns: 60mm 1fr; gap: 9mm; align-items: start; margin-bottom: 6mm; }
.h-sec { font-family: Georgia, serif; font-size: 14pt; font-weight: 700; color: var(--accent2); padding-bottom: 1.6mm; margin-bottom: 3mm; border-bottom: 1.5px solid var(--accent); break-after: avoid; }
.ing { background: var(--cream2); padding: 5mm 5mm 3mm; border-radius: 1.5mm; }
.ing .h-sec { margin-top: 0; }
.grp { break-inside: avoid; margin-bottom: 3.5mm; }
.grp h4 { margin: 0 0 1.4mm; font-size: 7.6pt; letter-spacing: .16em; text-transform: uppercase; color: var(--accent); font-weight: 700; break-after: avoid; }
.ing ul { list-style: none; padding: 0; margin: 0; }
.ing li { position: relative; padding: 0 0 1.4mm 4mm; font-size: 9pt; line-height: 1.4; break-inside: avoid; }
.ing li::before { content: ""; position: absolute; left: 0; top: 1.9mm; width: 1.5mm; height: 1.5mm; border-radius: 50%; background: var(--accent); }
.steps { counter-reset: passo; }
.steps .grp { break-inside: auto; margin-bottom: 3mm; }
.steps .grp h4 { color: var(--accent2); font-size: 8pt; margin-bottom: 2mm; }
.steps ol { list-style: none; padding: 0; margin: 0; }
.steps li { counter-increment: passo; position: relative; padding: 0 0 2.6mm 8.5mm; font-size: 9.6pt; line-height: 1.5; break-inside: avoid; }
.steps li::before { content: counter(passo); position: absolute; left: 0; top: .2mm; width: 5.6mm; height: 5.6mm; border-radius: 50%; background: var(--accent); color: #fff; font: 700 8pt/5.6mm Georgia, serif; text-align: center; }
.strip { break-inside: avoid; margin: 1mm 0 6mm; }
.strip .row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 3mm; }
.strip .row div { height: 40mm; border-radius: 1.5mm; background-size: cover; background-position: center; }
.strip .cap { font-size: 7pt; letter-spacing: .16em; text-transform: uppercase; color: var(--muted); margin-bottom: 2mm; }
.dicas { background: #f6e6cf; border-left: 3px solid var(--accent); padding: 4mm 5mm 2.5mm; margin-bottom: 5mm; break-inside: avoid; }
.dicas .h-sec { font-size: 12pt; border: 0; padding: 0; margin-bottom: 2mm; }
.dicas ul { margin: 0; padding-left: 4.5mm; }
.dicas li { font-size: 9.2pt; line-height: 1.5; margin-bottom: 1.6mm; }
.dicas li::marker { color: var(--accent); }
.fonte { border: 1px solid var(--line); padding: 3mm 4mm; font-size: 8.2pt; line-height: 1.5; margin-bottom: 4mm; break-inside: avoid; background: #fffaf0; }
.fonte b { font-size: 6.8pt; letter-spacing: .18em; text-transform: uppercase; color: var(--accent); display: block; margin-bottom: 1mm; }
.fonte .u { word-break: break-all; }
.notas { border: 1px dashed #c6b194; padding: 3mm 4mm; font-size: 7.8pt; line-height: 1.5; color: var(--muted); break-inside: avoid; }
.notas b { font-size: 6.8pt; letter-spacing: .18em; text-transform: uppercase; display: block; margin-bottom: 1mm; color: var(--muted); }
`;

const doc = (body, extra = '') => `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}${extra}</style></head><body>${body}</body></html>`;

// altura da foto de abertura: receitas longas tentam alturas menores ate caberem em menos paginas
const HERO_MM = [86, 72, 58, 46]; // indice = nivel de densidade (classes .d0 a .d3 no CSS)

// ---------- secoes ----------
function coverHtml() {
  // mosaico: as receitas listadas em <livro>/ebooks/capa.json (array de numeros, ou {"receitas":[...]}); sem o arquivo, as 6 primeiras do livro
  const capaFile = path.join(book, 'ebooks', 'capa.json');
  let wanted = [];
  if (fs.existsSync(capaFile)) {
    const j = JSON.parse(fs.readFileSync(capaFile, 'utf8'));
    wanted = (Array.isArray(j) ? j : j.receitas || []).map(Number);
  }
  let picked = wanted.map(n => ordered.find(r => r.n === n)).filter(Boolean);
  for (const r of ordered) if (picked.length < 6 && !picked.includes(r)) picked.push(r);
  // capaPosicao (CSS object-position, ex.: "50% 70%") foca o doce: o x vale para o mosaico (recorte lateral), o y para a foto de abertura (recorte vertical)
  const tiles = picked.slice(0, 6).map(r => `<div style="background-image:url(${img(r.imagemCapa) || ''});background-position:${esc(r.capaPosicao || 'center')}"></div>`).join('');
  return `<section class="sec cover"><div class="mosaic">${tiles}</div><div class="band"></div>
    <div class="titlebox"><div class="kicker">Livro de receitas</div><h1>${esc(title)}</h1><div class="rule"></div><div class="sub">${esc(subtitle)}</div></div>
    <div class="foot">Receitas adaptadas de vídeos do YouTube</div></section>`;
}

function introHtml() {
  const canais = [...new Set(ordered.map(r => r.canal))];
  return `<section class="sec intro"><div class="flow"><div class="eyebrow">Antes de começar</div><h2 class="page-title">Introdução</h2><div class="page-rule"></div>
    <p class="lead">Doces que já adoçaram milhões de telas, agora na sua cozinha, com passo a passo escrito e do jeito brasileiro de medir.</p>
    <p>Este livro reúne ${recipes.length} sobremesas escolhidas entre vídeos de receitas muito assistidos no YouTube. Cada receita foi adaptada a partir do vídeo indicado e da sua descrição: os ingredientes e os passos foram reescritos em português, com xícaras, colheres e gramas, e acompanham imagens extraídas do próprio vídeo.</p>
    <p>Todo o crédito é dos criadores. Ao final de cada receita há uma caixa <b>Fonte</b> com o canal, o título do vídeo, o número de visualizações e o link para assistir ao original, e a última página do livro traz a lista completa de ${ordered.length === 1 ? 'vídeo' : 'vídeos'} e canais: ${esc(canais.join(', '))}.</p>
    <p>As receitas estão organizadas por categoria e, dentro de cada uma, em ordem alfabética. O sumário mostra a página de cada uma.</p>
    <div class="medidas"><div class="h-sec">Medidas caseiras usadas</div><div class="mgrid"><div><b>1 xícara (chá)</b>240 ml</div><div><b>1 colher de sopa</b>15 ml</div><div><b>1 colher de sobremesa</b>10 ml</div><div><b>1 colher de chá</b>5 ml</div><div><b>1 colher de café</b>2,5 ml</div><div><b>Forno médio</b>180 °C</div></div></div>
    <div class="note"><b>Sobre as quantidades.</b> Quando o vídeo não informa uma medida ou um tempo e foi preciso estimá-lo, isso vem declarado na caixa discreta <i>Notas do editor</i> da própria receita. Fornos variam: use os tempos como referência e confie no ponto do doce. Para a receita exata do autor, o vídeo original é a melhor fonte.</div></div></section>`;
}

function tocHtml(pages) {
  let out = '', cat = null;
  for (const r of ordered) {
    if (r.categoria !== cat) { cat = r.categoria; out += `<div class="toc-cat">${esc(cat)}</div>`; }
    out += `<div class="toc-item"><span class="nm">${esc(r.nome)}</span><span class="by">${esc(r.canal)}</span><span class="dots"></span><span class="pg">${pages ? pages.get(r.n) : ''}</span></div>`;
  }
  return `<section class="sec toc"><div class="flow"><div class="eyebrow">Neste livro</div><h2 class="page-title">Sumário</h2><div class="page-rule"></div>${out}</div></section>`;
}

function creditsHtml() {
  const rows = ordered.map((r, i) => `<tr><td class="n">${i + 1}</td><td><b>${esc(r.nome)}</b><br>${esc(r.tituloVideo)}<br><span class="by">Canal ${esc(r.canal)} &middot; ${fmtViews(r.visualizacoes)} visualizações &middot; </span><a class="u" href="${esc(r.url)}">${esc(r.url)}</a></td></tr>`).join('');
  return `<section class="sec credits"><div class="flow"><div class="eyebrow">Fontes</div><h2 class="page-title">Créditos</h2><div class="page-rule"></div>
    <table><tbody>${rows}</tbody></table>
    <p class="legal">As receitas deste livro foram adaptadas dos vídeos acima, com texto reescrito e imagens extraídas deles apenas para ilustrar o passo a passo. Os vídeos e suas marcas pertencem aos respectivos canais; assista aos originais e inscreva-se para apoiar os criadores. Visualizações conforme consultadas na época da elaboração do livro.</p></div></section>`;
}

function recipeHtml(r, withHeader, level = 0) {
  const heroMm = HERO_MM[level];
  const bg = u => u ? `style="background-image:url(${u})"` : '';
  const cover = img(r.imagemCapa);
  const grupos = (r.grupos || []).map(g => `<div class="grp">${g.titulo ? `<h4>${esc(g.titulo)}</h4>` : ''}<ul>${g.ingredientes.map(i => `<li>${esc(i)}</li>`).join('')}</ul></div>`).join('');
  const passos = (r.passos || []).map(p => `<div class="grp">${p.titulo ? `<h4>${esc(p.titulo)}</h4>` : ''}<ol>${p.itens.map(i => `<li>${esc(i)}</li>`).join('')}</ol></div>`).join('');
  const steps = (r.imagensPassos || []).map(img).filter(Boolean);
  const meta = [['Rendimento', r.rendimento], ['Preparo', r.tempoPreparo], ['Tempo total', r.tempoTotal], ['Dificuldade', r.dificuldade]]
    .map(([k, v]) => `<div><div class="k">${k}</div><div class="v">${esc(v || '—')}</div></div>`).join('');
  return `<section class="sec recipe d${level}">
    ${withHeader ? `<div class="hdr"><b>${esc(title)}</b><span>Receita ${pad(r.n)}</span></div>` : ''}
    <div class="hero" style="height:${heroMm}mm">${cover ? `<img src="${cover}" alt="" style="object-position:${esc(r.capaPosicao || '50% 50%')}">` : ''}<span class="chip">${esc(r.categoria)}</span></div>
    <div class="flow"><h2 class="r-title">${esc(r.nome)}</h2>
    <div class="meta">${meta}</div>
    <p class="resumo">${esc(r.resumo)}</p>
    <div class="cols"><div class="ing"><div class="h-sec">Ingredientes</div>${grupos}</div><div class="steps"><div class="h-sec">Modo de preparo</div>${passos}</div></div>
    ${steps.length ? `<div class="strip"><div class="cap">O passo a passo em imagens</div><div class="row">${steps.map(u => `<div ${bg(u)}></div>`).join('')}</div></div>` : ''}
    ${(r.dicas || []).length ? `<div class="dicas"><div class="h-sec">Dicas</div><ul>${r.dicas.map(d => `<li>${esc(d)}</li>`).join('')}</ul></div>` : ''}
    <div class="fonte"><b>Fonte</b>Canal <strong>${esc(r.canal)}</strong> &middot; vídeo “${esc(r.tituloVideo)}” &middot; ${fmtViews(r.visualizacoes)} visualizações<br><a class="u" href="${esc(r.url)}">${esc(r.url)}</a></div>
    ${r.observacoes && r.observacoes.trim() ? `<div class="notas"><b>Notas do editor</b>${esc(r.observacoes)}</div>` : ''}
  </div></section>`;
}

// ---------- renderizacao ----------
const outDir = path.join(book, 'ebooks');
fs.mkdirSync(path.join(outDir, 'receitas'), { recursive: true });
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
async function stamp(pdf, leftTextFor, firstNumber, skipFirst) {
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const color = rgb(0.49, 0.40, 0.33), accent = rgb(0.71, 0.33, 0.17);
  pdf.getPages().forEach((p, i) => {
    if (skipFirst && i === 0) return;
    const { width } = p.getSize();
    const m = 15 * 2.8346, y = 10 * 2.8346;
    p.drawLine({ start: { x: m, y: y + 11 }, end: { x: width - m, y: y + 11 }, thickness: 0.5, color: rgb(0.89, 0.83, 0.72) });
    const left = leftTextFor(i);
    if (left) p.drawText(left, { x: m, y, size: 7.5, font, color });
    const num = String(firstNumber + i);
    p.drawText(num, { x: width - m - bold.widthOfTextAtSize(num, 9), y, size: 9, font: bold, color: accent });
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
const fixed = { cover: await countPages(coverBuf), intro: await countPages(introBuf), cred: await countPages(credBuf) };
// 3) sumario: o numero de paginas dele nao depende dos numeros; renderiza e conta, depois renderiza de novo com as paginas
let tocBuf = await renderPdf(doc(tocHtml(null)));
const tocPages = await countPages(tocBuf);
let cursor = fixed.cover + fixed.intro + tocPages + 1; // numero da 1a pagina da 1a receita (1-based)
const startPage = new Map();
for (const r of ordered) { startPage.set(r.n, cursor); cursor += recPdf.get(r.n).pages; }
tocBuf = await renderPdf(doc(tocHtml(startPage)));
if (await countPages(tocBuf) !== tocPages) throw new Error('o sumario mudou de tamanho');

// 4) livro completo (pdf-lib)
const book_ = await PDFDocument.create();
book_.setTitle(title); book_.setSubject(subtitle); book_.setLanguage('pt-BR'); book_.setProducer('build-ebooks.mjs'); book_.setCreator('youtube-receitas-ebook');
const pageOwner = []; // por pagina: nome da receita (para o rodape) ou titulo do livro
async function append(buf, label) {
  const src = await PDFDocument.load(buf);
  const pgs = await book_.copyPages(src, src.getPageIndices());
  pgs.forEach(p => { book_.addPage(p); pageOwner.push(label); });
}
await append(coverBuf, ''); await append(introBuf, title); await append(tocBuf, title);
for (const r of ordered) await append(recPdf.get(r.n).buf, `${r.categoria}  |  ${r.nome}`);
await append(credBuf, title);
await stamp(book_, i => pageOwner[i], 1, true);
const bookBytes = await book_.save();
fs.writeFileSync(path.join(outDir, 'livro-completo.pdf'), bookBytes);

// 5) HTML autocontido do livro completo
const fullHtml = doc(coverHtml() + introHtml() + tocHtml(startPage) + ordered.map(r => recipeHtml(r, false, recPdf.get(r.n).level)).join('') + creditsHtml(),
  `@media screen{ html,body{ background:#e8ddc8 } .sec{ background:var(--cream); width:210mm; min-height:297mm; margin:8mm auto; box-shadow:0 2px 14px rgba(0,0,0,.25) } }`);
fs.writeFileSync(path.join(outDir, 'livro-completo.html'), fullHtml);

// 6) PDFs individuais (com cabecalho do livro)
const individual = [];
for (const r of [...recipes].sort((a, b) => a.n - b.n)) {
  const { buf } = await renderRecipe(r, true);
  const pdf = await PDFDocument.load(buf);
  pdf.setTitle(`${r.nome} — ${title}`); pdf.setLanguage('pt-BR');
  await stamp(pdf, () => `${title}  |  ${r.nome}`, 1, false);
  const file = path.join(outDir, 'receitas', `${pad(r.n)}-${slugify(r.nome)}.pdf`);
  const bytes = await pdf.save();
  fs.writeFileSync(file, bytes);
  individual.push({ file: path.relative(book, file), pages: pdf.getPageCount(), kb: Math.round(bytes.length / 1024) });
}

await browser.close();

console.log(JSON.stringify({
  livro: { pdf: 'ebooks/livro-completo.pdf', paginas: book_.getPageCount(), kb: Math.round(bookBytes.length / 1024) },
  estrutura: { capa: fixed.cover, intro: fixed.intro, sumario: tocPages, creditos: fixed.cred, receitas: Object.fromEntries(ordered.map(r => [pad(r.n), `p.${startPage.get(r.n)} (${recPdf.get(r.n).pages} pag)`])) },
  individuais: individual,
}, null, 1));

// Busca anonima no YouTube (ordenada por visualizacoes) e gera uma lista de candidatos.
// Uso: node search.mjs [--out <pasta>] [--count N] [--min-min 3] [--max-min 25] "consulta 1" "consulta 2" ...
//   --out        pasta do livro (padrao: <projeto>/livro-de-receitas); grava candidates.json la
//   --count      quantos candidatos filtrados mostrar no ranking final (padrao 30)
//   --min-min / --max-min  duracao minima/maxima em minutos (padrao 3 / 25; exclui shorts)
// A SELECAO final (variedade, receita de verdade, pt-BR) e feita por quem usa a skill, ver SKILL.md.
import { launch } from './launch.mjs';
import { DEFAULT_BOOK_DIR } from './config.mjs';
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const opt = { out: DEFAULT_BOOK_DIR, count: 30, minMin: 3, maxMin: 25 };
const queries = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--out') opt.out = args[++i];
  else if (a === '--count') opt.count = parseInt(args[++i], 10);
  else if (a === '--min-min') opt.minMin = parseFloat(args[++i]);
  else if (a === '--max-min') opt.maxMin = parseFloat(args[++i]);
  else queries.push(a);
}
if (!queries.length) { console.error('Informe ao menos uma consulta. Ex.: node search.mjs --count 20 "receita de pudim"'); process.exit(1); }

const parseDur = s => (s ? s.split(':').map(Number).reduce((a, b) => a * 60 + b, 0) : 0);
// "65.118.592 visualizações" -> 65118592
const parseViews = t => { const n = (t || '').replace(/[^\d]/g, ''); return n ? parseInt(n, 10) : 0; };
function walk(o, out) {
  if (!o || typeof o !== 'object') return;
  if (o.videoRenderer) out.push(o.videoRenderer);
  for (const k in o) walk(o[k], out);
}

const browser = await launch();
const ctx = await browser.newContext({ locale: 'pt-BR', viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const all = new Map();

for (const q of queries) {
  // sp=CAM%253D => ordenar por numero de visualizacoes
  const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}&sp=CAM%253D`;
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  try { // banner de consentimento: recusar tudo
    await page.getByRole('button', { name: /rejeitar tudo|reject all/i }).first().click({ timeout: 4000 });
    await page.waitForTimeout(1500);
  } catch {}
  await page.waitForTimeout(2500);
  let data = await page.evaluate(() => window.ytInitialData);
  if (!data) { await page.waitForTimeout(3000); data = await page.evaluate(() => window.ytInitialData); }
  const vs = []; walk(data, vs);
  let n = 0;
  for (const v of vs) {
    const id = v.videoId; if (!id || all.has(id)) continue;
    const dur = v.lengthText?.simpleText;
    const viewText = v.viewCountText?.simpleText || '';
    all.set(id, {
      id, title: v.title?.runs?.map(r => r.text).join('') || '',
      channel: v.ownerText?.runs?.[0]?.text || '',
      viewsText: viewText, views: parseViews(viewText),
      duration: dur || '', seconds: parseDur(dur), query: q,
    });
    n++;
  }
  console.log(`${q} -> ${vs.length} resultados, ${n} novos`);
}
await browser.close();

fs.mkdirSync(opt.out, { recursive: true });
const list = [...all.values()].sort((a, b) => b.views - a.views);
fs.writeFileSync(path.join(opt.out, 'candidates.json'), JSON.stringify(list, null, 2));
const ok = list.filter(v => v.seconds >= opt.minMin * 60 && v.seconds <= opt.maxMin * 60).slice(0, opt.count);
console.log(`\ntotal bruto: ${list.length} | filtrados (${opt.minMin}-${opt.maxMin} min), top ${opt.count}:\n`);
for (const v of ok) console.log(`${v.id}\t${v.duration}\t${v.views.toLocaleString('pt-BR')}\t${v.channel} | ${v.title}`);
console.log(`\ncandidates.json salvo em ${opt.out}`);

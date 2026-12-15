// Gera <pasta>/sobremesas.md e sobremesas.json (indice numerado dos videos escolhidos).
// Uso: node build-book.mjs [pasta] [titulo]
// Le em <pasta>: ids.txt (ids separados por virgula, na ordem do livro), candidates.json (search.mjs),
// playlist.json (playlist.mjs) e, opcionalmente, names.json ({ "<id>": "Nome do prato" }).
import fs from 'fs';
import path from 'path';
import { DEFAULT_BOOK_DIR } from './config.mjs';
const out = process.argv[2] || DEFAULT_BOOK_DIR;
const title = process.argv[3] || 'Livro de Receitas';
const rd = f => path.join(out, f);
const ids = fs.readFileSync(rd('ids.txt'), 'utf8').trim().split(',');
const cand = Object.fromEntries(JSON.parse(fs.readFileSync(rd('candidates.json'), 'utf8')).map(v => [v.id, v]));
const pl = JSON.parse(fs.readFileSync(rd('playlist.json'), 'utf8'));
const names = fs.existsSync(rd('names.json')) ? JSON.parse(fs.readFileSync(rd('names.json'), 'utf8')) : {};
const items = ids.map((id, i) => {
  const v = cand[id];
  if (!v) throw new Error(`id ${id} nao esta em candidates.json`);
  return { n: i + 1, dessert: names[id] || v.title, title: v.title, channel: v.channel, views: v.views, viewsText: v.viewsText, duration: v.duration, url: `https://www.youtube.com/watch?v=${id}`, id };
});
const fmt = n => n.toLocaleString('pt-BR');
let md = `# ${title}\n\nPlaylist (temporária/anônima): ${pl.playlistUrl}\n\nURL de watch completa: ${pl.watchUrl}\n\n| # | Prato | Vídeo | Canal | Views | Duração | Link |\n|---|---|---|---|---|---|---|\n`;
for (const x of items) md += `| ${x.n} | ${x.dessert} | ${x.title.replace(/\|/g, '/')} | ${x.channel} | ${fmt(x.views)} | ${x.duration} | ${x.url} |\n`;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(rd('sobremesas.md'), md);
fs.writeFileSync(rd('sobremesas.json'), JSON.stringify({ title, playlistUrl: pl.playlistUrl, watchUrl: pl.watchUrl, items }, null, 2));
console.log(md);

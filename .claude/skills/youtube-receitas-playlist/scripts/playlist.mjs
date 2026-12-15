// Monta uma playlist temporaria SEM login: watch_videos?video_ids=... redireciona para &list=TLGG...
// Uso: node playlist.mjs ID1,ID2,... [pasta]   (grava playlist.json em <pasta>, padrao <projeto>/livro-de-receitas)
import { launch } from './launch.mjs';
import { DEFAULT_BOOK_DIR } from './config.mjs';
import fs from 'fs';
import path from 'path';
const ids = process.argv[2];
const out = process.argv[3] || DEFAULT_BOOK_DIR;
if (!ids) { console.error('Uso: node playlist.mjs ID1,ID2,... [pasta]'); process.exit(1); }
const browser = await launch();
const ctx = await browser.newContext({ locale: 'pt-BR' });
const page = await ctx.newPage();
await page.goto(`https://www.youtube.com/watch_videos?video_ids=${ids}`, { waitUntil: 'domcontentloaded' });
try { await page.getByRole('button', { name: /rejeitar tudo|reject all/i }).first().click({ timeout: 4000 }); } catch {}
await page.waitForTimeout(3000);
const final = page.url();
const list = new URL(final).searchParams.get('list');
const res = { watchUrl: final, listId: list, playlistUrl: list ? `https://www.youtube.com/playlist?list=${list}` : null };
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'playlist.json'), JSON.stringify(res, null, 2));
console.log(res);
await browser.close();
if (!list) { console.error('ERRO: o YouTube nao devolveu list=TLGG...'); process.exit(2); }

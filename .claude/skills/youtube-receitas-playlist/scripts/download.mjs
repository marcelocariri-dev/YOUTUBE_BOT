// Baixa uma playlist pelo app local baixa.fm (aba Playlist). Resultado: um ZIP com todos os videos.
// Uso: node download.mjs <playlistUrl> [pasta] [formato=MP4|MP3] [timeoutMin=30]
// Env: APP_URL (padrao http://localhost:5173/). O app/API precisam estar rodando.
import { launch } from './launch.mjs';
import { DEFAULT_BOOK_DIR, APP_URL } from './config.mjs';
import fs from 'fs';
const [url, outDir = DEFAULT_BOOK_DIR, fmt = 'MP4', tmin = '30'] = process.argv.slice(2);
if (!url) { console.error('Uso: node download.mjs <playlistUrl> [pasta] [MP4|MP3] [timeoutMin]'); process.exit(1); }
fs.mkdirSync(outDir, { recursive: true });
const browser = await launch();
const ctx = await browser.newContext({ acceptDownloads: true, locale: 'pt-BR', viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const fail = async (msg) => {
  await page.screenshot({ path: `${outDir}/erro.png`, fullPage: true }).catch(() => {});
  console.log('ERRO:', msg, '\nBODY:', (await page.locator('body').innerText().catch(() => '')).slice(0, 1500));
  await browser.close(); process.exit(1);
};
await page.goto(APP_URL, { waitUntil: 'networkidle' });
// modo e formato sao inputs de radio (visualmente ocultos): usar check({force:true})
await page.getByRole('radio', { name: /^playlist$/i }).check({ force: true });
await page.getByLabel('Link do YouTube').fill(url);
await page.getByRole('radio', { name: new RegExp('^' + fmt + '$', 'i') }).check({ force: true });
await page.getByRole('button', { name: /^Escolher músicas$/i }).click();
console.log('submetido, aguardando playlist...');
const toggle = page.getByRole('button', { name: /(Selecionar|Desmarcar) todas/i }).first();
try { await toggle.waitFor({ timeout: 120000 }); } catch { await fail('tela da playlist nao apareceu'); }
if (/Selecionar todas/i.test(await toggle.innerText())) await toggle.click();
await page.waitForTimeout(500);
const bar = (await page.locator('body').innerText()).match(/\d+\s+selecionad[^\n]*\n?[^\n]*/i)?.[0];
console.log('barra:', JSON.stringify(bar));
const dlBtn = page.getByRole('button', { name: /Baixar selecionadas/i }).first();
const [dl] = await Promise.all([
  page.waitForEvent('download', { timeout: parseInt(tmin) * 60000 }),
  dlBtn.click(),
]).catch(async e => { await fail('sem download: ' + e.message); });
const dest = `${outDir}/${dl.suggestedFilename()}`;
await dl.saveAs(dest);
console.log('SALVO:', dest, fs.statSync(dest).size, 'bytes');
await browser.close();

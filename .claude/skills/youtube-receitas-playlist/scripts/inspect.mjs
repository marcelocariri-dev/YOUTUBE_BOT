// Depuracao: imprime a arvore de acessibilidade do app antes/depois de "Escolher musicas".
// Uso: node inspect.mjs <playlistUrl> [MP4|MP3]
import { launch } from './launch.mjs';
import { APP_URL } from './config.mjs';
const [url, fmt = 'MP4'] = process.argv.slice(2);
if (!url) { console.error('Uso: node inspect.mjs <playlistUrl> [MP4|MP3]'); process.exit(1); }
const b = await launch(); const p = await b.newPage({ locale: 'pt-BR' });
await p.goto(APP_URL, { waitUntil: 'networkidle' });
await p.getByRole('radio', { name: /^playlist$/i }).check({ force: true });
await p.getByLabel('Link do YouTube').fill(url);
await p.getByRole('radio', { name: new RegExp('^' + fmt + '$', 'i') }).check({ force: true });
console.log(await p.locator('main').ariaSnapshot());
await p.getByRole('button', { name: /Escolher músicas/i }).click();
await p.waitForTimeout(15000);
console.log(await p.locator('body').ariaSnapshot());
await b.close();

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
// Abre o chromium do Playwright; se a versao do pacote npm nao bater com os
// navegadores instalados, cai para um chromium qualquer em %LOCALAPPDATA%/ms-playwright.
export async function launch(opts = {}) {
  try { return await chromium.launch({ headless: true, ...opts }); } catch {}
  const root = path.join(process.env.LOCALAPPDATA || '', 'ms-playwright');
  const dirs = fs.existsSync(root)
    ? fs.readdirSync(root).filter(d => /^chromium-\d+$/.test(d)).sort((a, b) => parseInt(b.split('-')[1]) - parseInt(a.split('-')[1]))
    : [];
  for (const d of dirs) {
    const exe = path.join(root, d, 'chrome-win64', 'chrome.exe');
    if (fs.existsSync(exe)) return chromium.launch({ headless: true, executablePath: exe, ...opts });
  }
  throw new Error('nenhum chromium encontrado (rode: npx playwright install chromium)');
}

// Caminhos e URLs compartilhados. Tudo pode ser sobrescrito por variavel de ambiente ou argumento.
import path from 'path';
import { fileURLToPath } from 'url';

const here = path.dirname(fileURLToPath(import.meta.url));
// scripts/ -> youtube-receitas-playlist/ -> skills/ -> .claude/ -> <projeto>
export const PROJECT_ROOT = path.resolve(here, '..', '..', '..', '..');
export const DEFAULT_BOOK_DIR = process.env.BOOK_DIR || path.join(PROJECT_ROOT, 'livro-de-receitas');
export const APP_URL = process.env.APP_URL || 'http://localhost:5173/';
export const API_URL = process.env.API_URL || 'http://localhost:3333';

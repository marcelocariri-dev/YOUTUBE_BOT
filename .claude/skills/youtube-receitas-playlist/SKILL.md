---
name: youtube-receitas-playlist
description: Usar para buscar os melhores vídeos de um tema no YouTube com Playwright (ex.: receitas), montar uma playlist temporária sem conta (watch_videos → list=TLGG…) e baixar em MP4/MP3 pelo app local baixa.fm na aba Playlist. Gera ZIP com os vídeos e um índice numerado (sobremesas.json/.md) em livro-de-receitas/.
---

# Buscar vídeos no YouTube e baixar via baixa.fm

Fluxo: pesquisar (anônimo) → escolher os melhores → playlist temporária `TLGG…` → baixar pelo app local → conferir.
Scripts em `.claude/skills/youtube-receitas-playlist/scripts/` (Playwright, ES modules). Saídas vão para `<projeto>/livro-de-receitas/` (mude com `BOOK_DIR` ou argumento de pasta).

## Pré-requisitos

- App rodando: web em `http://localhost:5173` e API em `http://localhost:3333` (não iniciar/parar por aqui; ver README do projeto). Outras URLs: env `APP_URL`, `API_URL`.
- Dependências, uma vez: `cd .claude/skills/youtube-receitas-playlist/scripts && npm i`
- Navegador: `npx playwright install chromium` se faltar. `launch.mjs` já cai para qualquer chromium em `%LOCALAPPDATA%/ms-playwright` se a versão do pacote não bater.
- Espaço em disco: ~150–200 MB por vídeo em MP4 (12 vídeos ≈ 2 GB).

## Passos

Todos os comandos rodam dentro da pasta `scripts/`.

1. **Pesquisar candidatos** (ordenado por visualizações, sem login):
   `node search.mjs --count 30 "receita de pudim" "receita de brigadeiro" ...`
   Opções: `--out <pasta>`, `--min-min 3`, `--max-min 25`. Grava `candidates.json` e imprime o ranking filtrado (id, duração, views, canal, título). Use uma consulta por prato/tema para ter variedade.

2. **Selecionar** (decisão sua, lendo o ranking/`candidates.json`). Critérios:
   - vídeo de receita de verdade (descartar compilações, reacts, "top 10", ASMR sem receita, trailers);
   - duração de 3 a 25 min; nunca shorts;
   - maior número de views entre os que atendem;
   - variedade: um vídeo por prato, sem repetir canal à toa;
   - maioria em pt-BR (alguns em inglês são aceitáveis se forem muito bons).
   Salve em `livro-de-receitas/ids.txt` (ids separados por vírgula, na ordem do livro) e, opcional, `names.json` `{ "<id>": "Nome do prato" }`.

3. **Criar a playlist temporária** (sem conta, nada é criado na conta de ninguém):
   `node playlist.mjs ID1,ID2,...` → grava `playlist.json` com `playlistUrl` (`https://www.youtube.com/playlist?list=TLGG…`).
   A lista TLGG é temporária: baixe no mesmo dia.

4. **Conferir a playlist na API** (antes de baixar):
   `curl -s -G http://localhost:3333/api/playlists --data-urlencode "url=<playlistUrl>"`
   Deve devolver JSON com `trackCount` igual ao número de ids e as `tracks` (título, autor, duração). Se vier menor, algum vídeo está indisponível/restrito: troque-o.

5. **Baixar** pelo app (UI automatizada):
   `node download.mjs "<playlistUrl>" [pasta] [MP4|MP3] [timeoutMin]` (padrão: `livro-de-receitas`, MP4, 30 min).
   Para rodar em segundo plano e acompanhar: `node download.mjs ... > download.log 2>&1 &`. O download é **um ZIP** (`Untitled List.zip`) e demora; com ~2 GB conte 15+ min, então use timeout alto (ex.: 45). Não interromper.
   Fatos da UI (usados pelo script; confira com `node inspect.mjs <playlistUrl>` se a interface mudar):
   - Modo e formato são `input type=radio` visualmente ocultos: `getByRole('radio', {name:/^playlist$/i}).check({force:true})`, idem `MP4`/`MP3`.
   - Campo: `getByLabel('Link do YouTube')`.
   - No modo Playlist o botão é **"Escolher músicas"**, que abre o seletor de faixas.
   - Botão alternado **"Selecionar todas" / "Desmarcar todas"** (clicar só se estiver em "Selecionar todas"); a barra mostra "N selecionadas · formato MP4".
   - Botão final **"Baixar selecionadas"** dispara o download do ZIP.

6. **Índice e verificação**:
   - `node build-book.mjs [pasta] ["Título do livro"]` gera `sobremesas.json` e `sobremesas.md` (n, prato, título, canal, views, duração, url, id) a partir de `ids.txt`, `candidates.json`, `playlist.json`, `names.json`.
   - Conferir o ZIP: 1 arquivo `NN - Canal - Título.mp4` por vídeo, tamanhos plausíveis (`python -I -m zipfile -l "<zip>"`). Nomes com acento podem sair em codificação não UTF-8 (cp437): ao extrair, casar pelo prefixo `NN` e renomear usando o id de `sobremesas.json`.

## Regras

- Nunca entrar em conta Google/YouTube; tudo é anônimo. Playlists `TLGG…` não ficam salvas em nenhuma conta.
- Banner de consentimento: recusar tudo (os scripts já fazem).
- Respeitar direitos autorais: material para uso pessoal/estudo; ao publicar um livro, creditar canal e link de cada vídeo.
- Não subir `*.zip`, `videos/` e `frames/` ao git (já estão no `.gitignore`).
- Se `search.mjs` voltar 0 resultados, o YouTube pode ter mudado o layout (`ytInitialData`/`videoRenderer`) ou exibido consentimento: rodar com tela (editar `launch.mjs` para `headless:false`) e investigar.

## Saídas (`livro-de-receitas/`)

```
candidates.json      ranking bruto da busca
ids.txt, names.json  seleção final (ordem do livro)
playlist.json        watchUrl, listId, playlistUrl (TLGG…)
sobremesas.json/.md  índice numerado dos vídeos
Untitled List.zip    vídeos baixados (MP4/MP3)
erro.png             só se o download falhar (screenshot)
```

Próxima etapa (extrair vídeos, legendas e frames para o ebook): skill `youtube-receitas-ebook`.

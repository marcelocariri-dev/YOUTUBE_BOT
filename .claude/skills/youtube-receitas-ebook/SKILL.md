---
name: youtube-receitas-ebook
description: Usar para transformar vídeos de receitas já baixados (pela skill youtube-receitas-playlist) em ebooks PDF — extrai descrição e quadros dos vídeos, escreve as receitas em pt-BR com subagentes (grupos de 4) e gera o livro completo (capa, introdução, sumário, receitas, créditos) mais um PDF por receita.
---

# Vídeos de receitas -> ebooks PDF

Fluxo: preparar fontes -> escrever receitas (JSON) -> gerar PDFs -> conferir visualmente.
Scripts em `.claude/skills/youtube-receitas-ebook/scripts/` (ES modules). Tudo trabalha na pasta do livro, padrão `<projeto>/livro-de-receitas/` (passe outra pasta como 1º argumento).

## Pré-requisitos

- Skill `youtube-receitas-playlist` já executada: existem `sobremesas.json` e `videos/NN-<id>.mp4` na pasta do livro.
- Playwright instalado em `../youtube-receitas-playlist/scripts` (`npm i` lá). Os scripts reutilizam o `launch.mjs` dele (cai para qualquer chromium em `%LOCALAPPDATA%/ms-playwright`).
- Uma vez: `cd .claude/skills/youtube-receitas-ebook/scripts && npm i` (instala `pdf-lib`).
- ffmpeg: usa `node_modules/ffmpeg-static` do projeto, ou `FFMPEG=<caminho>`.
- Opcional, só para conferir PDFs: `pip install pymupdf` (usado por `preview-pdf.py`).

## 1. Preparar as fontes

`node prep-sources.mjs [pasta] [--frames 16] [--only 1,2] [--force] [--skip-web] [--skip-frames]`

Gera, por vídeo `NN`:
- `fontes/NN.json`: título, canal, views, duração, **descrição completa** e metadados de legenda;
- `frames/NN/f01..f16.jpg` (960 px de largura, distribuídos no vídeo) e candidatos de capa `cover-85/90/95.jpg` (prato pronto costuma aparecer no fim; `cover.jpg` = 90%);
- `fontes/_resumo.json` com o log.

Limitação conhecida: as legendas voltam **vazias**, porque o `timedtext` do YouTube exige um token. As fontes reais são a **descrição** (muitas trazem os ingredientes) e os **quadros** (texto na tela, panelas, quantidades visuais).

Aviso: os MP4 baixados pelo app podem trazer a faixa de áudio **dublada automaticamente em inglês** do YouTube, então o áudio local pode não ser o idioma original. Não use o áudio como referência de idioma; confie na descrição, no título e nos quadros.

## 2. Escrever as receitas (orquestração)

Convenção: **planejar com Opus** (conferir as 12 fontes, decidir categorias e critérios) e **dividir os vídeos em grupos de 4, um subagente Sonnet por grupo**, em paralelo. Cada subagente lê `fontes/NN.json`, olha os quadros (ferramenta de leitura de imagens) e grava `receitas/NN.json`. Depois o orquestrador valida os JSONs e as imagens e corrige o que faltar.

Dê a cada subagente a lista de números, as regras abaixo e este esquema exato (um arquivo por vídeo, caminhos de imagem relativos à pasta do livro):

```json
{ "n": 1, "id": "<id do video>", "url": "https://www.youtube.com/watch?v=<id>",
  "canal": "", "tituloVideo": "", "visualizacoes": 0,
  "nome": "nome da sobremesa", "resumo": "2-3 frases",
  "rendimento": "12 pedaços (forma de 30 x 24 cm)", "tempoPreparo": "20 min",
  "tempoTotal": "1h", "dificuldade": "Fácil | Média | Difícil",
  "categoria": "Bolos | Tortas | Doces de colher | Gelados | Docinhos | ...",
  "grupos": [ { "titulo": "Massa", "ingredientes": ["2 ovos", "1 xícara (240 ml) de açúcar"] } ],
  "passos": [ { "titulo": "Preparo da massa", "itens": ["Passo 1...", "Passo 2..."] } ],
  "dicas": ["..."],
  "imagemCapa": "frames/NN/hero.jpg",
  "capaPosicao": "50% 60%",
  "imagensPassos": ["frames/NN/f02.jpg", "frames/NN/f08.jpg", "frames/NN/f12.jpg"],
  "observacoes": "estimativas e incertezas declaradas" }
```

Regras de escrita:
- Fiel ao vídeo: ingredientes e etapas vêm da descrição e dos quadros; não invente etapas ou ingredientes.
- Português do Brasil, com medidas brasileiras (xícara de chá 240 ml, colher de sopa 15 ml, gramas, ml, °C). Converta medidas estrangeiras (cups, oz, °F).
- Texto com palavras próprias (nada de copiar a descrição ou a legenda). Passos curtos, no imperativo, um por item.
- Quantidade, tempo ou temperatura **estimados** (não ditos no vídeo ou na descrição) devem ser declarados em `observacoes`; sem estimativas, `observacoes` fica `""`.
- Capa (foto de abertura): só o **doce pronto** (inteiro ou uma fatia), nítido e bem iluminado; nunca rosto/corpo do apresentador como assunto, legenda queimada nem texto grande (mãos discretas são aceitas). Varra os **últimos 40% do vídeo a cada 4 s** (mais os primeiros ~40 s, onde há `teaser` do doce) com ffmpeg em resolução cheia para `frames/NN/hero/` (nomes `tSSSS.jpg`), olhe em contact sheets (`tile`) e depois em tamanho real; se o melhor quadro tiver rosto ou legenda na borda, **recorte** com ffmpeg (`crop`, mantendo ≥1280 px de largura quando o vídeo permitir). Salve como `frames/NN/hero.jpg` e use `"imagemCapa": "frames/NN/hero.jpg"`. Opcional `"capaPosicao": "50% 70%"` (CSS `object-position`): o x centraliza o doce no mosaico da capa do livro, o y no recorte da foto de abertura.
- Não apague marcas d'água nem logos dos canais (sem `delogo`): o crédito de cada vídeo fica visível.
- `imagensPassos`: exatamente 3 quadros distintos, em ordem (preparo, montagem/cocção, finalização), nítidos, mostrando a comida (sem rosto como assunto nem legenda grande), sem a capa repetida.
- Validar antes de encerrar: JSON válido (`node -e "JSON.parse(require('fs').readFileSync('receitas/NN.json','utf8'))"`), todos os campos preenchidos, 3 imagens de passo, e todos os caminhos de imagem existindo.

## 3. Gerar os PDFs

`node build-ebooks.mjs [pasta] [--title "As Melhores Sobremesas do YouTube"] [--subtitle "..."] [--only 1,2]`

Lê `receitas/*.json` e grava em `<pasta>/ebooks/`:
- `livro-completo.pdf`: capa (mosaico das 6 fotos mais apetitosas: liste os números das receitas em `ebooks/capa.json`, ex. `[2, 7, 11, 9, 6, 10]`; sem o arquivo, as 6 primeiras do livro), introdução, sumário por categoria **com números de página exatos**, receitas ordenadas por categoria e nome, créditos (canal e link de cada vídeo); rodapé numerado;
- `livro-completo.html`: versão autocontida (imagens em base64) para pré-visualizar no navegador;
- `receitas/NN-<slug>.pdf`: um PDF por receita, mesmo layout com faixa de cabeçalho do livro (NN = número do vídeo).

Como funciona: cada seção vira um PDF separado no chromium (A4), as páginas são contadas e unidas com `pdf-lib`; o sumário é renderizado depois que as páginas de cada receita são conhecidas e o rodapé é carimbado no fim. Receitas longas tentam 4 níveis de densidade (foto menor, texto mais compacto) até caber em 2 páginas. Fontes: Playfair Display se instalada, senão Georgia (serifa) e Segoe UI/Arial (corpo); sem download de fontes. Os links são clicáveis. Imagem ausente gera aviso `AVISO: imagem nao encontrada` e a receita sai sem ela.

## 4. Conferência visual

`python preview-pdf.py ebooks/livro-completo.pdf ebooks/preview 1,3,4-5 --zoom 1.2` gera PNGs (`ebooks/preview/livro-completo-pNN.png`) e imprime o total de páginas. Abra com a ferramenta de leitura de imagens e confira: capa, sumário (a página indicada abre a receita certa), pelo menos 2 receitas (imagens inteiras e sem corte estranho, acentos corretos, ingredientes sem quebra feia, títulos não órfãos), créditos em 1 página. Ajustes de layout ficam no CSS dentro de `build-ebooks.mjs`; ajustes de conteúdo, no `receitas/NN.json` (depois rode o build de novo; leva cerca de 15 s).

Regra de commit: `livro-de-receitas/frames/`, `videos/` e `*.zip` estão no `.gitignore`; os PDFs de `ebooks/` podem ser versionados ou ignorados conforme a necessidade.

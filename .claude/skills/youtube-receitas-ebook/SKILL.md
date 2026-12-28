---
name: youtube-receitas-ebook
description: Usar para transformar vídeos de receitas já baixados (pela skill youtube-receitas-playlist) em ebooks PDF — extrai descrição e quadros, TRANSCREVE a narração localmente (Whisper, obrigatório), escreve as receitas em pt-BR com subagentes (grupos de 4) e gera o livro completo no design "Confeitaria" (capa ilustrada, introdução, sumário, receitas, créditos) mais um PDF por receita.
---

# Vídeos de receitas -> ebooks PDF

Ordem SEMPRE: 1) fontes (descrição + quadros) -> 2) transcrição (obrigatória) -> 3) escrever receitas -> 4) gerar PDFs -> 5) conferência visual.
Scripts em `.claude/skills/youtube-receitas-ebook/scripts/`. Tudo trabalha na pasta do livro, padrão `<projeto>/livro-de-receitas/` (outra pasta como 1º argumento).

## Pré-requisitos

- Skill `youtube-receitas-playlist` já executada: existem `sobremesas.json` e `videos/NN-<id>.mp4` na pasta do livro.
- Playwright instalado em `../youtube-receitas-playlist/scripts` (`npm i` lá); os scripts reutilizam o `launch.mjs` dele.
- Uma vez: `cd scripts && npm i` (instala `pdf-lib`).
- Uma vez (transcrição e prévia): `python -m venv scripts/.venv` e depois `scripts/.venv/Scripts/pip install -r scripts/requirements.txt` (faster-whisper, `av==15.1.0`, pymupdf). Não suba o `av`: o 19.x quebra o faster-whisper 1.2.1 (TypeError em `metadata_errors`).
- ffmpeg: usa `node_modules/ffmpeg-static` do projeto, ou `FFMPEG=<caminho>`.

## 1. Preparar as fontes

`node prep-sources.mjs [pasta] [--frames 16] [--only 1,2] [--force] [--skip-web] [--skip-frames]`

Gera, por vídeo `NN`: `fontes/NN.json` (título, canal, views, duração, **descrição completa**), `frames/NN/f01..f16.jpg` (960 px) e candidatos de capa `cover-85/90/95.jpg`, mais `fontes/_resumo.json`.

Nota: o `timedtext` do YouTube devolve legenda **vazia** (exige token). Por isso a fala é transcrita localmente no passo 2; a descrição fica como fonte da lista de ingredientes e os quadros como confirmação visual.

## 2. Transcrever a narração (OBRIGATÓRIO, sempre rodar)

`scripts/.venv/Scripts/python.exe transcribe.py [pasta] [--model small] [--only 1,2] [--force]`

- Roda faster-whisper na CPU (int8), modelo `small` (baixa em `scripts/whisper-models/`). Custo: cerca de 0,6x o tempo real, ~1 h para 12 vídeos de ~8 min. **Rode em segundo plano** (`run_in_background`) e acompanhe o log; já transcritos são pulados (use `--force` para refazer).
- Saída: `transcricoes/NN.txt` (`[mm:ss] texto`), `transcricoes/NN.json` (idioma, segmentos) e `fontes/NN.json` ganha `transcript`, `transcriptSource` (`whisper-small`) e `transcriptLang`.
- A tag de idioma das faixas de áudio mente: faixas que parecem dubladas (`eng`) eram, na prática, português. O script escolhe a faixa não-inglesa se houver e detecta o idioma pelo próprio áudio.
- Vídeos só com música terminam como **`sem-fala`**: transcript vazio e `transcriptSource` = `whisper-<modelo>:sem-fala`. A guarda (`speech_verdict`) descarta o texto quando o VAD quase não deixa fala, o idioma tem `language_probability < 0.6` ou o texto é curto/repetitivo (alucinação do Whisper em música). Para esses vídeos a receita sai só de descrição + quadros, com as estimativas declaradas em `observacoes`.
- Só avance para o passo 3 quando todos os vídeos tiverem `transcricoes/NN.txt`.

## 3. Escrever as receitas (orquestração)

Convenção: **planejar com Opus** (conferir as fontes, decidir categorias e critérios) e **executar com Sonnet**: dividir os vídeos em grupos de 4, um subagente Sonnet por grupo, em paralelo. Cada subagente lê `fontes/NN.json` e `transcricoes/NN.txt`, olha os quadros (ferramenta de leitura de imagens) e grava `receitas/NN.json`. Depois o orquestrador valida os JSONs e as imagens e corrige o que faltar.

Hierarquia das fontes:
- **Transcrição = fonte primária** de quantidades, temperaturas, tempos e ordem dos passos.
- **Descrição** = lista de ingredientes (nomes e medidas escritas).
- **Quadros** = confirmação visual (texto na tela, formas, aparência do ponto).
- Se o Whisper parecer ter ouvido errado (nome estranho, número absurdo), confronte com descrição e quadros antes de usar.

Esquema exato (um arquivo por vídeo, caminhos de imagem relativos à pasta do livro):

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
  "imagemCapa": "frames/NN/hero.jpg", "capaPosicao": "50% 60%",
  "imagensPassos": ["frames/NN/f02.jpg", "frames/NN/f08.jpg", "frames/NN/f12.jpg"],
  "observacoes": "só o que continua estimado" }
```

Regras de escrita:
- Fiel ao vídeo: nada de etapas ou ingredientes inventados.
- Português do Brasil, medidas brasileiras (xícara de chá 240 ml, colher de sopa 15 ml, g, ml, °C); converta cups, oz, °F.
- Texto com palavras próprias (não copie descrição nem transcrição). Passos curtos, no imperativo, um por item.
- `observacoes` lista **apenas o que continua estimado** (não dito na fala nem na descrição); sem estimativas, `""`.
- Capa: só o doce pronto, nítido; nunca rosto/legenda grande. Varra os últimos 40% do vídeo (a cada 4 s) e os primeiros ~40 s com ffmpeg em resolução cheia para `frames/NN/hero/`, confira em contact sheets e salve `frames/NN/hero.jpg` (recorte com `crop` se preciso, mantendo ≥1280 px de largura quando possível). `capaPosicao` é um `object-position` CSS. Não apague marcas d'água.
- `imagensPassos`: exatamente 3 quadros distintos (preparo, montagem/cocção, finalização), nítidos, sem rosto como assunto, sem repetir a capa.
- Validar: JSON válido, campos preenchidos, 3 imagens de passo, todos os caminhos existindo.

## 4. Gerar os PDFs (design Confeitaria, padrão)

`node build-ebooks.mjs [pasta] [--title "..."] [--subtitle "..."] [--only 1,2] [--nome livro-completo] [--receitas receitas] [--capa capa.json] [--comercial]`

Design **Confeitaria**: fundo creme, títulos em letra cursiva dourada (Great Vibes), texto em Cormorant Garamond e corpo sans, aquarela na capa e no sumário. Fontes OFL e imagens ficam em `assets/` (embutidas em base64, sem download). Lê `receitas/*.json` e `ebooks/capa.json` (objeto com `titulo`, `subtitulo`, `chamada`, `rodape` e `receitas` = números do mosaico; ou array simples) e grava em `<pasta>/ebooks/`:
- `<nome>.pdf` (padrão `livro-completo.pdf`): capa, introdução (diz que as receitas vêm da descrição, dos quadros e da transcrição), sumário por categoria com **números de página exatos**, receitas por categoria e nome (2 páginas cada), créditos; rodapé numerado;
- `<nome>.html`: versão autocontida para o navegador;
- `receitas/NN-<slug>.pdf`: um PDF por receita, com cabeçalho do livro.

Cada seção vira PDF no chromium, as páginas são contadas e unidas com `pdf-lib`. Receitas longas tentam 4 níveis de densidade (foto de abertura menor) até caber em 2 páginas; confira `estrutura.receitas` no JSON impresso (`p.N (2 pag)`). `--nome` serve quando o leitor de PDF está com `livro-completo.pdf` aberto (erro EBUSY): grave com outro nome.

`--receitas <pasta>` troca a pasta dos `NN.json` (PDFs individuais vão para `ebooks/<pasta>/`); `--capa <arquivo>` escolhe o JSON de textos da capa em `ebooks/`. O build avisa se o número no subtítulo ("12 sobremesas...") não bate com as receitas geradas. A capa deste design é só arte (o mosaico de `receitas` na capa não é usado). `--comercial` (com `--autor`) está na seção "Edição comercial".

Design alternativo: `scripts/build-ebooks.classico.mjs` (visual antigo, mosaico de 6 fotos na capa, mesmos argumentos, sem `--nome`). `build-ebooks.antigo.mjs` é cópia de segurança; não usar.

## 5. Conferência visual

`scripts/.venv/Scripts/python.exe preview-pdf.py ebooks/<nome>.pdf ebooks/preview 1,3,4-5 --zoom 1.1` gera `ebooks/preview/<nome>-pNN.png` e imprime o total de páginas. Abra com a ferramenta de leitura de imagens: capa, sumário (a página indicada abre a receita certa), pelo menos 2 receitas (imagens sem corte estranho, acentos corretos, sem títulos órfãos), créditos em 1 página. Layout: CSS dentro de `build-ebooks.mjs`; conteúdo: `receitas/NN.json`, depois rode o build de novo (~25 s).

Commit: `livro-de-receitas/frames/`, `videos/` e `*.zip` estão no `.gitignore`; `transcricoes/` e `ebooks/` podem ser versionados conforme a necessidade.

## Edição comercial (para vender)

Por quê: quadros de vídeo e texto copiado de descrição/legenda são conteúdo de terceiros e não podem ser vendidos. A edição comercial usa receitas **reescritas com voz própria** e **fotos com licença de uso comercial**, mantendo o design Confeitaria. Convenção: **planejar com Opus** (grupos, critérios, conferência) e **executar com Sonnet** (reescrita e busca de fotos).

Passos (tudo na pasta do livro):
1. **Reescrever** `receitas/NN.json` -> `receitas-comercial/NN.json` com subagentes Sonnet em grupos de 4, voz original (nada de frases copiadas), **mantendo todos os números** (quantidades, temperaturas, tempos). Esquema = o da seção 3, mais `"notaCozinha"` (aviso curto ao leitor, pode ser `""`), `"inspiracao": "Inspirada no vídeo de <canal>"`, `"imagemCapa": "fotos/NN.jpg"`, `"imagensPassos": []`, `"observacoes": ""`. Conferência numérica obrigatória: extraia todos os números do original e da reescrita e compare os multisets (diferenças só se justificadas, ex.: conversão de unidade). Confira também acentos (UTF-8 sem `�`).
2. **Fotos**: uma por receita em `fotos/NN.jpg` (3:2, >= 2000 px quando possível), só de Unsplash, Pexels, Pixabay ou Wikimedia Commons com licença de uso comercial. Registre em `fotos/creditos.json`: `[{n, arquivo, titulo, autor, fonte, url, licenca, licencaUrl, obs}]`. `obs` começando com "Semelhante" marca foto ilustrativa (doce parecido), e o livro avisa na legenda. Pexels/Pixabay/Unsplash costumam bloquear automação; o Commons funciona (API de busca + `Special:FilePath`). CC BY e CC BY-SA exigem atribuição (autor, licença, link); o livro já a imprime.
3. **Capa**: `ebooks/capa-comercial.json` (`titulo`, `subtitulo`, `chamada`, `rodape`); não altere `capa.json`. O subtítulo da edição comercial **não cita o YouTube** (ex.: "12 receitas essenciais para inspirar o seu dia").
4. **Gerar**: `node build-ebooks.mjs --comercial --receitas receitas-comercial --capa capa-comercial.json --nome confeitaria-edicao-comercial --autor "Nome ou Marca"` (`--autor` vai na capa, na página de direitos e nos metadados)

O modo comercial: recusa qualquer caminho `frames/` (erro); sem faixa de passos se `imagensPassos` está vazio; troca Fonte/Notas do editor só por "Nota da cozinha" (se houver); legenda "Foto: autor / Wikimedia Commons, licença" sob a foto (nos PDFs individuais com os links); introdução própria; sumário sem nomes de canais; páginas: capa, direitos, "Nota editorial", introdução, sumário, receitas, "Créditos das fotos". Fotos grandes são reduzidas a 2400 px só no PDF. Saída: `ebooks/confeitaria-edicao-comercial.pdf/.html` e `ebooks/receitas-comercial/`.

**Regra:** o YouTube (e os canais) só é mencionado na página "Nota editorial" (receita -> canal que inspirou). Nunca na capa, introdução, receitas, rodapés, créditos das fotos nem nos textos dos `receitas-comercial/*.json` usados no PDF. O campo `inspiracao` do JSON não é impresso.

Conferir: `grep -c "frames/"` no HTML deve dar 0; cada receita <= 2 páginas; sumário bate com as páginas; previews (passo 5) de capa, direitos, nota editorial, introdução, sumário, 2 receitas e créditos; extraia o texto por página (PyMuPDF) e confirme que "YouTube"/"vídeo" só aparecem na Nota editorial. Corte ruim de foto: ajuste `capaPosicao` no JSON da receita.

Antes de publicar, o usuário deve: conferir o nome/marca passado em `--autor` (sem ele fica "[Seu nome]" na página de direitos), **rechecar cada licença e a página da foto** (as licenças podem mudar e é responsabilidade de quem publica), e decidir se mantém as fotos "ilustrativas" ou troca por fotos exatas.

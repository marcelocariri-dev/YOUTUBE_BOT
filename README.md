# baixa.fm

Baixe vídeos e playlists do YouTube em **MP3** (320 kbps) ou **MP4** (até 1080p).
Na playlist dá para baixar tudo de uma vez ou escolher as faixas.

```
apps/
  api/   Node + Express + TypeScript, DDD / arquitetura limpa, @distube/ytdl-core + ffmpeg
  web/   React + Vite + Tailwind v4 + shadcn/ui
```

## Rodando

Requisitos: **Node 22.22+** (exigência do ytdl-core v5). O ffmpeg já vem pelo `ffmpeg-static`.

```bash
npm install
npm run dev        # API em :3333 e front em :5173 (o Vite faz proxy de /api)
```

Ou separado: `npm run dev:api` e `npm run dev:web`. Build: `npm run build`.

Configuração da API em `apps/api/.env.example` (`PORT`, `CORS_ORIGIN`, `YT_COOKIES_PATH`, `PLAYLIST_MAX_ITEMS`, `FFMPEG_PATH`).

## Endpoints

| Método | Rota | Corpo / query | Resposta |
|---|---|---|---|
| GET | `/api/health` | | `{ status: "ok" }` |
| GET | `/api/videos` | `?url=` | dados do vídeo |
| GET | `/api/playlists` | `?url=` | playlist com as faixas |
| POST | `/api/downloads/video` | `{ url, format: "mp3" \| "mp4" }` | arquivo `.mp3` / `.mp4` |
| POST | `/api/downloads/playlist` | `{ url, format, videoIds?: string[] }` | `.zip` (sem `videoIds` = playlist inteira) |

Erros sempre no formato `{ error: { code, message } }`:
`400` link/formato inválido · `404` não encontrado · `413` faixas demais · `422` privado/restrito/região · `502` falha ao falar com o YouTube · `503` YouTube bloqueou (bot check / rate limit).

```bash
curl "localhost:3333/api/playlists?url=https://www.youtube.com/playlist?list=PL..."
curl -X POST localhost:3333/api/downloads/video -H 'content-type: application/json' \
  -d '{"url":"https://youtu.be/E2vONfzoyRI","format":"mp3"}' -OJ
```

## Arquitetura da API

```
src/
  domain/            regras de negócio, sem dependência externa
    media/entities         Video, Playlist (seleção de faixas, nomes de arquivo)
    media/value-objects    VideoId, PlaylistId (parse de links), MediaFormat
    media/ports            VideoRepository, PlaylistRepository, MediaStreamer, ArchiveWriter
  application/       casos de uso: GetVideoInfo, GetPlaylist, DownloadVideo, DownloadPlaylist
  infrastructure/    adaptadores: ytdl-core (repositórios + streamer), ffmpeg, zip
  presentation/http  controllers, validação (zod), tratamento de erros, rotas
  main/              composition root (container.ts), app e servidor
```

As dependências apontam para dentro: `presentation → application → domain ← infrastructure`.
Trocar o ytdl-core por outra biblioteca é escrever novos adaptadores e mudar `main/container.ts`.

Como funciona o download:
- **MP3**: melhor áudio → ffmpeg (libmp3lame 320k), com título e artista nas tags.
- **MP4**: melhor vídeo até 1080p (H.264 primeiro) + melhor áudio, juntados pelo ffmpeg em MP4 fragmentado, transmitido sem arquivo temporário.
- **Playlist**: uma faixa por vez dentro de um zip. Se uma faixa falhar, ela é pulada e listada em `FALHAS.txt`.

## Front

```
src/
  components/ui/          componentes shadcn (button, input, checkbox, toggle-group)
  domain/                 tipos (Video, Playlist, MediaFormat)
  services/               cliente HTTP e mediaService (endpoints da API)
  features/downloader/
    hooks/                useFileDownload, usePlaylist, usePlaylistSelection
    components/           HomeScreen, PlaylistScreen, TrackTable, SelectionBar, BackgroundVideo…
    Downloader.tsx        orquestra as telas
```

O vídeo de fundo da tela inicial é `E2vONfzoyRI` (`BACKGROUND_VIDEO_ID` em `Downloader.tsx`).

## Se o YouTube bloquear

Em servidores (principalmente VPS e cloud) o YouTube costuma pedir "confirme que não é um robô".
Exporte os cookies de uma conta logada no formato Netscape (`cookies.txt`) e aponte `YT_COOKIES_PATH` para o arquivo.
Isso também libera vídeos com restrição de idade.

> Use apenas para conteúdo que você tem direito de baixar. Os Termos de Serviço do YouTube restringem downloads fora dos recursos oficiais.

import { PassThrough, type Readable } from "node:stream";
import { chooseFormat, Quality, type VideoFormat, type VideoInfo, type Ytdl } from "@distube/ytdl-core";
import type { MediaFormat, MediaStreamer, Video } from "../../domain/index.js";
import { runFfmpeg } from "../ffmpeg/runFfmpeg.js";
import { translateYtdlError } from "./translateYtdlError.js";

const MAX_HEIGHT = 1080;
const MP3_BITRATE = "320k";

export class YtdlMediaStreamer implements MediaStreamer {
  constructor(
    private readonly ytdl: Ytdl,
    private readonly ffmpegPath: string,
  ) {}

  stream(video: Video, format: MediaFormat): Readable {
    return format.isAudio ? this.mp3(video) : this.mp4(video);
  }

  /** Melhor áudio disponível → MP3 320 kbps com título e artista nas tags. */
  private mp3(video: Video): Readable {
    const audio = this.ytdl.download(video.id, {
      quality: Quality.HighestAudio,
      filter: { hasAudio: true, hasVideo: false },
    });

    return runFfmpeg(this.ffmpegPath, [audio], [
      "-i", "pipe:3",
      "-vn",
      "-c:a", "libmp3lame",
      "-b:a", MP3_BITRATE,
      "-metadata", `title=${video.title}`,
      "-metadata", `artist=${video.author}`,
      "-f", "mp3",
      "pipe:1",
    ]);
  }

  /** Vídeo até 1080p + melhor áudio, juntados num MP4 fragmentado (dá para transmitir sem arquivo temporário). */
  private mp4(video: Video): Readable {
    const output = new PassThrough();

    this.ytdl
      .getInfo(video.id)
      .then((info) => {
        const { videoFormat, audioFormat } = pickMp4Formats(info);
        const inputs = [videoFormat, audioFormat].map((f) => this.ytdl.open(info, f).read());
        const audioIsAac = audioFormat.container === "mp4";

        runFfmpeg(this.ffmpegPath, inputs, [
          "-i", "pipe:3",
          "-i", "pipe:4",
          "-map", "0:v:0",
          "-map", "1:a:0",
          "-c:v", "copy",
          ...(audioIsAac ? ["-c:a", "copy"] : ["-c:a", "aac", "-b:a", "192k"]),
          "-metadata", `title=${video.title}`,
          "-metadata", `artist=${video.author}`,
          "-movflags", "frag_keyframe+empty_moov",
          "-f", "mp4",
          "pipe:1",
        ])
          .on("error", (err) => output.destroy(err))
          .pipe(output);
      })
      .catch((error) => output.destroy(translateYtdlError(error)));

    return output;
  }
}

function pickMp4Formats(info: VideoInfo): { videoFormat: VideoFormat; audioFormat: VideoFormat } {
  const videoFormat = chooseFormat(info.formats, {
    quality: Quality.HighestVideo,
    filter: [
      // H.264 primeiro: toca em qualquer player.
      (f) => f.hasVideo && !f.hasAudio && f.container === "mp4" && f.videoCodec?.startsWith("avc1") === true && (f.height ?? 0) <= MAX_HEIGHT,
      (f) => f.hasVideo && !f.hasAudio && f.container === "mp4" && (f.height ?? 0) <= MAX_HEIGHT,
    ],
  });
  const audioFormat = chooseFormat(info.formats, {
    quality: Quality.HighestAudio,
    filter: [
      { hasAudio: true, hasVideo: false, container: "mp4" },
      { hasAudio: true, hasVideo: false },
    ],
  });
  return { videoFormat, audioFormat };
}

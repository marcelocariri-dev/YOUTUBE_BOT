import { spawn } from "node:child_process";
import { PassThrough, type Readable, type Writable } from "node:stream";

/**
 * Roda o ffmpeg com cada entrada num descritor próprio (pipe:3, pipe:4, ...) e devolve a saída (pipe:1).
 * Se quem consome a saída desistir, o processo e as entradas são encerrados.
 */
export function runFfmpeg(ffmpegPath: string, inputs: Readable[], args: string[]): Readable {
  const output = new PassThrough();
  const child = spawn(ffmpegPath, ["-hide_banner", "-loglevel", "error", ...args], {
    stdio: ["ignore", "pipe", "pipe", ...inputs.map(() => "pipe" as const)],
  });

  let stderr = "";
  let failed = false;
  const fail = (err: Error) => {
    if (failed) return;
    failed = true;
    child.kill("SIGKILL");
    inputs.forEach((i) => i.destroy());
    output.destroy(err);
  };

  inputs.forEach((input, i) => {
    const pipe = child.stdio[3 + i] as Writable;
    pipe.on("error", () => {}); // EPIPE quando o ffmpeg termina antes de ler tudo
    input.on("error", fail).pipe(pipe);
  });

  child.stderr!.on("data", (chunk: Buffer) => {
    stderr = (stderr + chunk.toString()).slice(-2000);
  });
  child.on("error", fail);
  child.on("close", (code) => {
    if (code !== 0 && !failed) fail(new Error(`ffmpeg saiu com código ${code}: ${stderr.trim()}`));
  });

  child.stdout!.pipe(output);
  output.on("close", () => {
    if (child.exitCode === null) child.kill("SIGKILL");
    inputs.forEach((i) => i.destroy());
  });

  return output;
}

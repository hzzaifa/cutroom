import { execFile } from "node:child_process";

const MAX_OUTPUT = 1 << 29;

/** The desktop app brings its own copies and points here to them. */
const BINARIES = {
  ffmpeg: () => process.env.CUTROOM_FFMPEG || "ffmpeg",
  ffprobe: () => process.env.CUTROOM_FFPROBE || "ffprobe",
};

/** Runs ffmpeg or ffprobe and resolves with what it printed. */
export function runTool(tool: keyof typeof BINARIES, args: string[]): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    execFile(
      BINARIES[tool](),
      args,
      { maxBuffer: MAX_OUTPUT, encoding: "buffer" },
      (error, stdout, stderr) => {
        if (!error) resolve(stdout);
        else if (error.code === "ENOENT") {
          reject(new Error(`${tool} is not installed (brew install ffmpeg)`));
        } else {
          const lastLines = stderr.toString().trim().split("\n").slice(-4).join(" ");
          reject(new Error(`${tool}: ${lastLines || error.message}`));
        }
      },
    );
  });
}

/** Overwrites its output and only prints errors. */
export const ffmpeg = (...args: string[]): Promise<Buffer> =>
  runTool("ffmpeg", ["-y", "-v", "error", ...args]);

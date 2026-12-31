/** Puts everything the app needs besides its code next to it, so that nothing has to be installed. */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

/** What GitHub lists for ffmpeg-static b6.1.1. Its installer doesn't check what it downloads. */
const FFMPEG_HASHES: Record<string, string> = {
  "darwin-arm64": "a90e3db6a3fd35f6074b013f948b1aa45b31c6375489d39e572bea3f18336584",
  "darwin-x64": "ebdddc936f61e14049a2d4b549a412b8a40deeff6540e58a9f2a2da9e6b18894",
};

const require = createRequire(import.meta.url);
const dist = path.resolve(import.meta.dirname, "../dist");
const resources = path.join(dist, "resources");
const repo = path.resolve(import.meta.dirname, "../../..");

const ffmpeg = require("ffmpeg-static") as string;
const { path: ffprobe } = require("@ffprobe-installer/ffprobe") as { path: string };

function checkFfmpeg(): void {
  const expected = FFMPEG_HASHES[`${process.platform}-${process.arch}`];
  if (!expected) return;
  const actual = createHash("sha256").update(fs.readFileSync(ffmpeg)).digest("hex");
  if (actual !== expected) throw new Error(`${ffmpeg} is not the ffmpeg we expect: ${actual}`);
}

function copyExecutable(source: string, name: string): void {
  const target = path.join(resources, name);
  fs.copyFileSync(source, target);
  fs.chmodSync(target, 0o755);
}

/** Recognises speech with what the Mac brings along. Xcode before version 26 can't build it. */
function buildSpeech(): void {
  if (process.platform !== "darwin") return;
  const target = `${process.arch === "arm64" ? "arm64" : "x86_64"}-apple-macosx13.0`;
  const source = path.join(repo, "apps/server/native/speech.swift");
  const output = path.join(resources, "speech");
  try {
    execFileSync("swiftc", ["-parse-as-library", "-O", "-target", target, source, "-o", output]);
  } catch {
    console.warn("The app will not recognise speech: Swift could not build speech.swift.");
  }
}

checkFfmpeg();
fs.mkdirSync(resources, { recursive: true });
copyExecutable(ffmpeg, "ffmpeg");
copyExecutable(ffprobe, "ffprobe");
buildSpeech();
fs.copyFileSync(`${ffmpeg}.LICENSE`, path.join(resources, "ffmpeg.LICENSE"));
copyExecutable(path.resolve(import.meta.dirname, "../resources/cutroom-mcp"), "cutroom-mcp");
fs.cpSync(path.join(repo, "apps/web/dist"), path.join(resources, "web"), { recursive: true });
/* The server reads its guides from next to its own code. */
fs.cpSync(path.join(repo, "apps/server/src/mcp/guides"), path.join(dist, "guides"), {
  recursive: true,
});

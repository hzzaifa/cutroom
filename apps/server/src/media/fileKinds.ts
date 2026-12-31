import type { AssetKind } from "@cutroom/contracts/project";

type CopiedKind = Exclude<AssetKind, "film">;

const EXTENSIONS: Record<CopiedKind, string[]> = {
  video: ["mp4", "mov", "webm", "mkv", "m4v"],
  audio: ["mp3", "wav", "m4a", "aac", "aif", "aiff", "caf", "flac", "ogg"],
  image: ["png", "jpg", "jpeg", "webp", "gif", "svg", "avif"],
  font: ["woff2", "woff", "ttf", "otf"],
};

export const IMPORTABLE = Object.values(EXTENSIONS).flat();

export function kindOfExtension(extension: string): CopiedKind | undefined {
  const kinds = Object.keys(EXTENSIONS) as CopiedKind[];
  return kinds.find((kind) => EXTENSIONS[kind].includes(extension));
}

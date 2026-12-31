import crypto from "node:crypto";

export type IdPrefix = "c" | "m" | "n" | "r" | "t" | "v";

export const createId = (prefix: IdPrefix): string =>
  `${prefix}_${crypto.randomBytes(3).toString("hex")}`;

export const hash = (text: string): string =>
  crypto.createHash("sha1").update(text).digest("hex").slice(0, 10);

export function requireNumber(value: unknown, field: string, min = -1e6, max = 1e6): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min || number > max) {
    throw new Error(`"${field}" must be a number from ${min} to ${max}.`);
  }
  return number;
}

/** Video encoders need even sizes. */
export const requireSize = (value: unknown): number =>
  2 * Math.round(requireNumber(value, "width/height", 16, 7680) / 2);

export const requireFps = (value: unknown): number => requireNumber(value, "fps", 1, 120);

/** Hides floating point noise, far below the length of a frame. */
export const roundTime = (seconds: number): number => Math.round(seconds * 1e5) / 1e5;

export const snapToFrame = (seconds: number, fps: number): number =>
  roundTime(Math.round(seconds * fps) / fps);

/** Two times closer than this are the same moment. */
export const SAME_TIME = 1e-4;

export const slugify = (name: string): string =>
  name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48) || "untitled";

/** Also the first part of the project's address, which can't be longer. */
export const isSlug = (text: string): boolean => /^[a-z0-9][a-z0-9-]{0,62}$/.test(text);

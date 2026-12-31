import type { Clip, Wiggle } from "@cutroom/contracts/project";
import { randomAt } from "./random.ts";

const DEFAULT_SPEED = 2;
/** Keeps the numbers of two seeds, and of two directions, apart. */
const SEED_STEP = 100_003;
const DIRECTIONS = ["x", "y", "rotation", "scale"] as const;

type Offsets = Record<(typeof DIRECTIONS)[number], number>;

/** From -1 to 1, without corners. */
function smoothNoise(position: number, seed: number): number {
  const index = Math.floor(position);
  const progress = position - index;
  const blend = progress ** 2 * (3 - 2 * progress);
  const [a, b] = [randomAt(index + seed), randomAt(index + 1 + seed)];
  return (a + (b - a) * blend) * 2 - 1;
}

/** How far a clip is from its place. It follows the project's time, so a cut doesn't make it jump. */
export function wiggleAt({ wiggle, start }: Clip, clipTime: number): Offsets {
  const offsets: Offsets = { x: 0, y: 0, rotation: 0, scale: 0 };
  if (!wiggle) return offsets;
  const { speed = DEFAULT_SPEED, seed = 1 }: Wiggle = wiggle;
  DIRECTIONS.forEach((direction, index) => {
    const noise = smoothNoise((start + clipTime) * speed, (seed * 4 + index) * SEED_STEP);
    offsets[direction] = (wiggle[direction] ?? 0) * noise;
  });
  return offsets;
}

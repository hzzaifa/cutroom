import type { EasingName } from "@cutroom/contracts/project";

export type Easing = (progress: number) => number;

const OVERSHOOT = 1.70158;

export const easings: Record<EasingName, Easing> = {
  linear: (x) => x,
  in: (x) => x ** 3,
  out: (x) => 1 - (1 - x) ** 3,
  inOut: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  back: (x) => 1 + (OVERSHOOT + 1) * (x - 1) ** 3 + OVERSHOOT * (x - 1) ** 2,
  hold: (x) => (x < 1 ? 0 : 1),
};

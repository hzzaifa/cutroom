import type { BezierEasing, EasingName } from "@cutroom/contracts/project";

export type Easing = (progress: number) => number;

const OVERSHOOT = 1.70158;

function bounce(x: number): number {
  const strength = 7.5625;
  const length = 2.75;
  if (x < 1 / length) return strength * x ** 2;
  if (x < 2 / length) return strength * (x - 1.5 / length) ** 2 + 0.75;
  if (x < 2.5 / length) return strength * (x - 2.25 / length) ** 2 + 0.9375;
  return strength * (x - 2.625 / length) ** 2 + 0.984375;
}

/** Swings past 1 and settles on it. */
const swing = (stiffness: number, turns: number): Easing => {
  return (x) => {
    if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1;
    return 1 - Math.exp(-stiffness * x) * Math.cos(turns * 2 * Math.PI * x) * (1 - x);
  };
};

export const easings: Record<EasingName, Easing> = {
  linear: (x) => x,
  in: (x) => x ** 3,
  out: (x) => 1 - (1 - x) ** 3,
  inOut: (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2),
  back: (x) => 1 + (OVERSHOOT + 1) * (x - 1) ** 3 + OVERSHOOT * (x - 1) ** 2,
  hold: (x) => (x < 1 ? 0 : 1),
  expo: (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)),
  spring: swing(5, 1.25),
  elastic: swing(4, 3),
  bounce,
};

/** Halvings of the range. More than a pixel ever shows. */
const BEZIER_STEPS = 24;

/** A curve as in CSS `cubic-bezier()`. */
export function bezier([x1, y1, x2, y2]: BezierEasing): Easing {
  const curve = (a: number, b: number, s: number) =>
    3 * a * s * (1 - s) ** 2 + 3 * b * s ** 2 * (1 - s) + s ** 3;
  return (x) => {
    if (x <= 0 || x >= 1) return x <= 0 ? 0 : 1;
    let low = 0;
    let high = 1;
    for (let step = 0; step < BEZIER_STEPS; step++) {
      const middle = (low + high) / 2;
      if (curve(x1, x2, middle) < x) low = middle;
      else high = middle;
    }
    return curve(y1, y2, (low + high) / 2);
  };
}

export const easingOf = (ease: EasingName | BezierEasing = "inOut"): Easing =>
  Array.isArray(ease) ? bezier(ease) : (easings[ease] ?? easings.inOut);

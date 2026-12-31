import type { Clip } from "@cutroom/contracts/project";
import { hasValue, valueAt } from "./keyframes.ts";

/** Below this an edge looks torn, in pixels. */
const MIN_FEATHER = 1;

/** Filters that are drawn before and after the ones that CSS has. */
interface FilterParts {
  before: string;
  after: string;
}

/** The clip's effects as a CSS filter. `extraBlur` comes from an entrance. */
export function effectsFilter(
  clip: Clip,
  time: number,
  extraBlur: number,
  extra: FilterParts,
): string {
  const value = (property: Parameters<typeof valueAt>[1]) => valueAt(clip, property, time);
  const blur = Math.max(0, value("blur")) + extraBlur;
  const [brightness, contrast, saturation] = [
    value("brightness"),
    value("contrast"),
    value("saturation"),
  ].map((amount) => Math.max(0, amount));
  const hue = value("hue");
  return [
    extra.before,
    clip.filter,
    brightness !== 1 && `brightness(${brightness})`,
    contrast !== 1 && `contrast(${contrast})`,
    saturation !== 1 && `saturate(${saturation})`,
    hue && `hue-rotate(${hue}deg)`,
    blur && `blur(${blur}px)`,
    extra.after,
  ]
    .filter(Boolean)
    .join(" ");
}

interface MaskCss {
  image: string;
  composite: string;
}

/** Made of gradients, because they are drawn at once: a picture would have to load first. */
export function maskCss(
  clip: Clip,
  time: number,
  frame: { width: number; height: number },
): MaskCss {
  const { mask } = clip;
  if (!mask || mask.shape === "path") return { image: "", composite: "" };
  const x = valueAt(clip, "maskX", time);
  const y = valueAt(clip, "maskY", time);
  const width = hasValue(clip, "maskW") ? valueAt(clip, "maskW", time) : frame.width;
  const height = hasValue(clip, "maskH") ? valueAt(clip, "maskH", time) : frame.height;
  const feather = Math.max(MIN_FEATHER, mask.feather ?? 0);
  if (width <= 0 || height <= 0) {
    const nothing = mask.invert ? "" : "linear-gradient(transparent,transparent)";
    return { image: nothing, composite: "" };
  }

  if (mask.shape === "ellipse") {
    const softness = Math.min(1, feather / (Math.min(width, height) / 2)) * 100;
    const [inside, outside] = mask.invert ? ["transparent", "#000"] : ["#000", "transparent"];
    const size = `${width / 2}px ${height / 2}px at calc(50% + ${x}px) calc(50% + ${y}px)`;
    const stops = `${inside} ${100 - softness}%,${outside} 100%`;
    return { image: `radial-gradient(${size},${stops})`, composite: "" };
  }

  const across = band("to right", x, width, feather);
  const down = band("to bottom", y, height, feather);
  if (!mask.invert) return { image: `${across},${down}`, composite: "intersect" };
  const all = "linear-gradient(#000,#000)";
  return { image: `${all},${across},${down}`, composite: "exclude,intersect" };
}

/** Solid between two edges, around a point that is `offset` from the centre. */
function band(direction: string, offset: number, size: number, feather: number): string {
  const at = (distance: number) => `calc(50% + ${offset + distance}px)`;
  const half = size / 2;
  const soft = Math.min(feather, half);
  const stops = [
    `transparent ${at(-half)}`,
    `#000 ${at(soft - half)}`,
    `#000 ${at(half - soft)}`,
    `transparent ${at(half)}`,
  ];
  return `linear-gradient(${direction},${stops.join(",")})`;
}

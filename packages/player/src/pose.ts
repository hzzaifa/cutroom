import type { Clip, Transition } from "@cutroom/contracts/project";
import { easings } from "./easing.ts";
import { valueAt } from "./keyframes.ts";
import { clamp } from "./math.ts";

/** Where and how a clip is drawn at one moment. */
export interface Pose {
  x: number;
  y: number;
  scale: number;
  rotation: number;
  opacity: number;
  blur: number;
  clipPath: string;
}

interface FrameSize {
  width: number;
  height: number;
}

const DEFAULT_TRANSITION_SECONDS = 0.5;

/** Position and keyframes, with the clip's entrance and exit on top. */
export function computePose(clip: Clip, time: number, frame: FrameSize): Pose {
  const pose: Pose = {
    x: valueAt(clip, "x", time),
    y: valueAt(clip, "y", time),
    scale: valueAt(clip, "scale", time),
    rotation: valueAt(clip, "rotation", time),
    opacity: valueAt(clip, "opacity", time),
    blur: 0,
    clipPath: "",
  };
  if (clip.enter?.type) {
    applyTransition(pose, clip.enter, "enter", time / transitionLength(clip, clip.enter), frame);
  }
  if (clip.exit?.type) {
    const left = clip.dur - time;
    applyTransition(pose, clip.exit, "exit", left / transitionLength(clip, clip.exit), frame);
  }
  return pose;
}

const transitionLength = (clip: Clip, transition: Transition): number =>
  Math.min(transition.dur || DEFAULT_TRANSITION_SECONDS, clip.dur);

/** `progress` runs from 0, fully away, to 1, fully in place. An exit runs it backwards. */
function applyTransition(
  pose: Pose,
  { type }: Transition,
  phase: "enter" | "exit",
  progress: number,
  { width, height }: FrameSize,
): void {
  if (progress >= 1) return;
  const eased = easings.out(clamp(progress));
  const away = 1 - eased;
  /* An exit carries on in the direction the entrance came from. */
  const direction = phase === "exit" ? -1 : 1;

  if (type === "pop") pose.opacity *= clamp(progress * 3);
  else if (type !== "wipe") pose.opacity *= eased;

  switch (type) {
    case "rise":
      pose.y += away * height * 0.06 * direction;
      break;
    case "drop":
      pose.y -= away * height * 0.06 * direction;
      break;
    case "left":
      pose.x -= away * width * 0.12 * direction;
      break;
    case "right":
      pose.x += away * width * 0.12 * direction;
      break;
    case "pop":
      pose.scale *=
        phase === "exit" ? 0.8 + 0.2 * eased : 0.7 + 0.3 * easings.back(clamp(progress));
      break;
    case "blur":
      pose.blur = away * 40;
      break;
    case "wipe":
      pose.clipPath =
        phase === "exit" ? `inset(0 0 0 ${away * 100}%)` : `inset(0 ${away * 100}% 0 0)`;
      break;
  }
}

export const poseTransform = ({
  x,
  y,
  scale,
  rotation,
}: Pick<Pose, "x" | "y" | "scale" | "rotation">): string =>
  `translate(${x}px,${y}px) scale(${scale}) rotate(${rotation}deg)`;

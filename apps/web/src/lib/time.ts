const twoDigits = (value: number): string => String(value).padStart(2, "0");

/** Minutes, seconds and frames: 0:07:12. */
export function formatTime(seconds: number, fps: number): string {
  const frames = Math.round(seconds * fps);
  const wholeSeconds = Math.floor(frames / fps);
  const restFrames = Math.round(frames - wholeSeconds * fps);
  return `${Math.floor(wholeSeconds / 60)}:${twoDigits(wholeSeconds % 60)}:${twoDigits(restFrames)}`;
}

export const roundTo = (value: number, digits: number): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

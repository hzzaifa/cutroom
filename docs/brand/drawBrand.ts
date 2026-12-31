/**
 * Draws the pictures of the brand: the light and film grain of the banner, and the icon of
 * the desktop app. Run it again after changing something here: `node docs/brand/drawBrand.ts`.
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { BrowserPage } from "../../apps/server/src/browser/browser.ts";
import { launchChrome } from "../../apps/server/src/browser/chrome.ts";

type Rgb = readonly [number, number, number];
type Point = readonly [x: number, y: number];

const BRAND = import.meta.dirname;
const ICON = path.resolve(import.meta.dirname, "../../apps/desktop/resources/icon.png");

const NIGHT: Rgb = [7, 8, 13];
const WHITE: Rgb = [241, 242, 245];

/** Soft lights, painted in this order. Positions and sizes are parts of the picture. */
const LIGHTS: { at: Point; size: Point; color: Rgb; strength: number }[] = [
  { at: [0.1, 0.42], size: [0.72, 0.8], color: [30, 92, 124], strength: 1 },
  { at: [0.04, 0.22], size: [0.4, 0.55], color: [127, 176, 201], strength: 0.95 },
  { at: [0.42, 1.02], size: [0.36, 0.3], color: [29, 90, 146], strength: 0.95 },
  { at: [-0.06, 0.08], size: [0.18, 0.46], color: [214, 226, 240], strength: 0.95 },
  { at: [0.86, 0.86], size: [0.3, 0.24], color: [150, 70, 32], strength: 0.95 },
  { at: [1, 0.94], size: [0.2, 0.2], color: [232, 172, 126], strength: 0.95 },
];

/** The dark shape that cuts into the light: a large circle at the top right. */
const SHADOW = { at: [1.02, 0.02] as Point, radius: 0.56, softness: 0.045 };

/** The logo, in a square of 72. The same shapes are in `apps/web/src/brand/mark.ts`. */
const MARK: Point[][] = [
  [
    [18, 0],
    [72, 0],
    [42, 34],
    [0, 34],
    [0, 18],
  ],
  [
    [0, 38],
    [42, 38],
    [72, 72],
    [18, 72],
    [0, 54],
  ],
];

const mix = (from: Rgb, to: Rgb, amount: number): Rgb => [
  from[0] + (to[0] - from[0]) * amount,
  from[1] + (to[1] - from[1]) * amount,
  from[2] + (to[2] - from[2]) * amount,
];

const smooth = (value: number): number => {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped * clamped * (3 - 2 * clamped);
};

function lightAt(x: number, y: number): Rgb {
  let color = NIGHT;
  for (const { at, size, color: light, strength } of LIGHTS) {
    const distance = ((x - at[0]) / size[0]) ** 2 + ((y - at[1]) / size[1]) ** 2;
    color = mix(color, light, strength * Math.exp(-distance * 1.4));
  }
  const fromShadow = Math.hypot(x - SHADOW.at[0], (y - SHADOW.at[1]) * 0.8) - SHADOW.radius;
  /* The edge is sharp at the top and dissolves further down. */
  const softness = SHADOW.softness * (1 + 3 * Math.max(0, y));
  return mix(color, NIGHT, 0.9 * (1 - smooth(0.5 + fromShadow / softness / 2)));
}

/** Always the same noise, so that drawing again doesn't change the files. */
function createNoise(): () => number {
  let state = 20_261_231;
  const next = () => {
    state = (Math.imul(state, 1_664_525) + 1_013_904_223) >>> 0;
    return state / 2 ** 32;
  };
  return () => next() + next() + next() - 1.5;
}

function isInside([x, y]: Point, corners: Point[]): boolean {
  let inside = false;
  corners.forEach(([x1, y1], index) => {
    const [x2, y2] = corners.at(index - 1) ?? [0, 0];
    if (y1 > y !== y2 > y && x < ((x2 - x1) * (y - y1)) / (y2 - y1) + x1) inside = !inside;
  });
  return inside;
}

/** How much of a pixel lies in a shape, from 0 to 1. */
function coverage(x: number, y: number, contains: (point: Point) => boolean): number {
  const steps = [0.125, 0.375, 0.625, 0.875];
  const hits = steps.flatMap((dx) => steps.filter((dy) => contains([x + dx, y + dy])));
  return hits.length / steps.length ** 2;
}

function writeImage(
  file: string,
  [width, height]: Point,
  colorAt: (x: number, y: number) => readonly [...Rgb, number],
): void {
  const pixels = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const color = colorAt(x, y).map((value) => Math.min(255, Math.max(0, Math.round(value))));
      pixels.set(color, (y * width + x) * 4);
    }
  }
  const input = ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${width}x${height}`, "-i", "-"];
  const quality = file.endsWith(".jpg") ? ["-q:v", "2"] : [];
  const { status, stderr } = spawnSync(
    process.env.CUTROOM_FFMPEG || "ffmpeg",
    ["-v", "error", "-y", ...input, "-frames:v", "1", ...quality, file],
    { input: pixels },
  );
  if (status !== 0) throw new Error(`Could not write ${file}: ${stderr}`);
}

function drawLight(): void {
  const noise = createNoise();
  const [width, height] = [1600, 1000];
  writeImage(path.join(BRAND, "light.jpg"), [width, height], (x, y) => {
    /* Just enough noise to hide the steps between colours. */
    const dither = noise() * 1.5;
    const [r, g, b] = lightAt(x / width, y / height);
    return [r + dither, g + dither, b + dither, 255];
  });
}

/** A tile of black and white specks. */
function drawGrain(): void {
  const noise = createNoise();
  writeImage(path.join(BRAND, "grain.png"), [256, 256], () => {
    const speck = noise();
    const tone = speck > 0 ? 255 : 0;
    return [tone, tone, tone, Math.abs(speck) * 70];
  });
}

/** On the grid of macOS icons: a rounded square of 824 in a picture of 1024. */
function drawIcon(): void {
  const noise = createNoise();
  const [size, square, corner, mark] = [1024, 824, 186, 400];
  const margin = (size - square) / 2;
  const inSquare = ([x, y]: Point) => {
    const dx = Math.abs(x - size / 2) - (square / 2 - corner);
    const dy = Math.abs(y - size / 2) - (square / 2 - corner);
    return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) <= corner;
  };
  const inMark = ([x, y]: Point) => {
    const point: Point = [
      ((x - (size - mark) / 2) / mark) * 72,
      ((y - (size - mark) / 2) / mark) * 72,
    ];
    return MARK.some((corners) => isInside(point, corners));
  };
  writeImage(ICON, [size, size], (x, y) => {
    const speck = noise() * 13;
    /* The part of the light where all its colours meet. */
    const light = lightAt(0.06 + ((x - margin) / square) * 0.92, (y - margin) / square);
    const lit: Rgb = [light[0] + speck, light[1] + speck, light[2] + speck];
    return [...mix(lit, WHITE, coverage(x, y, inMark)), 255 * coverage(x, y, inSquare)];
  });
}

drawLight();
drawGrain();
drawIcon();

async function drawBanner(): Promise<void> {
  const [width, height] = [1600, 720];
  const browser = await launchChrome();
  try {
    const page = await BrowserPage.open(browser, width, height);
    await page.goto(pathToFileURL(path.join(BRAND, "banner.html")).href);
    fs.writeFileSync(
      path.join(BRAND, "banner.jpg"),
      await page.screenshot({ format: "jpeg", quality: 88 }),
    );
  } finally {
    browser.close();
  }
}

await drawBanner();

import { BrowserPage, type Browser } from "../browser/browser.ts";

interface FrameSize {
  width: number;
  height: number;
}

export interface SheetLayout {
  columns: number;
  cellWidth: number;
  cellHeight: number;
}

const GAP = 10;
const LABEL_HEIGHT = 24;

export function layOutSheet({ width, height }: FrameSize, count: number): SheetLayout {
  const isWide = width > height;
  const cellWidth = isWide ? 460 : width === height ? 320 : 270;
  return {
    columns: Math.min(count, isWide ? 3 : 5),
    cellWidth,
    cellHeight: Math.round((cellWidth * height) / width),
  };
}

export interface SheetFrame {
  time: number;
  /** A JPEG. */
  image: Buffer;
}

/** Puts many frames on one picture, each with its time, so that an agent can judge the motion. */
export async function drawContactSheet(
  browser: Browser,
  frames: SheetFrame[],
  { columns, cellWidth, cellHeight }: SheetLayout,
): Promise<Buffer> {
  const rows = Math.ceil(frames.length / columns);
  const page = await BrowserPage.open(
    browser,
    columns * (cellWidth + GAP) + GAP,
    rows * (cellHeight + LABEL_HEIGHT + GAP) + GAP,
  );
  const bodyCss = [
    "margin:0",
    `padding:${GAP}px`,
    "background:#1b1b1b",
    "display:grid",
    `grid-template-columns:repeat(${columns},${cellWidth}px)`,
    `gap:${GAP}px`,
    "font:600 15px -apple-system,sans-serif",
    "color:#fff",
  ].join(";");
  const cells = frames.map(({ time, image }) => {
    const source = `data:image/jpeg;base64,${image.toString("base64")}`;
    return `<div>
      <img style="display:block;width:${cellWidth}px;height:${cellHeight}px" src="${source}">
      <div style="height:${LABEL_HEIGHT}px;padding-top:4px;box-sizing:border-box">${time.toFixed(2)}s</div>
    </div>`;
  });
  try {
    await page.evaluate(`
      document.body.style.cssText = ${JSON.stringify(bodyCss)};
      document.body.innerHTML = ${JSON.stringify(cells.join(""))};
      Promise.all([...document.images].map((image) => image.decode())).then(() => true);
    `);
    return await page.screenshot({ quality: 86 });
  } finally {
    void page.close();
  }
}

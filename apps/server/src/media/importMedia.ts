/** Bringing files and film pages into a project. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { ImportAnswer } from "@cutroom/contracts/api";
import type { Author } from "@cutroom/contracts/events";
import type { Asset, AssetKind, FilmMark } from "@cutroom/contracts/project";
import type { ProjectStore } from "../projects/projectStore.ts";
import type { FilmFolders } from "./filmFolders.ts";
import { IMPORTABLE, kindOfExtension } from "./fileKinds.ts";
import { probe } from "./probe.ts";

export interface FilmDetails {
  w?: number;
  h?: number;
  fps: number;
  frames: number;
  marks: FilmMark[];
}

/** Opens a film page and reads its size, length and named moments. */
export type InspectFilm = (slug: string, film: Asset) => Promise<FilmDetails>;

interface ImportOptions {
  by: Author;
}

interface FileOptions extends ImportOptions {
  /** What to call it, when not by its own name. */
  name?: string;
  /** Move the file instead of copying it. */
  move?: boolean;
}

interface PathOptions extends ImportOptions {
  /** Films only: the folder the page's relative links stay inside. */
  root?: string;
}

export class MediaImporter {
  private readonly store: ProjectStore;
  private readonly filmFolders: FilmFolders;
  private readonly inspectFilm: InspectFilm;

  constructor(store: ProjectStore, filmFolders: FilmFolders, inspectFilm: InspectFilm) {
    this.store = store;
    this.filmFolders = filmFolders;
    this.inspectFilm = inspectFilm;
  }

  /**
   * Imports a media file or a film page from anywhere on this computer. Only agents may ask for
   * this: a scene could do anything that the editor can.
   */
  async importPath(slug: string, typedPath: string, options: PathOptions): Promise<ImportAnswer> {
    const file = path.resolve(typedPath.trim().replace(/^~(?=\/)/, os.homedir()));
    if (!fs.existsSync(file)) throw new Error(`There is no file at ${file}`);
    if (/\.html?$/i.test(file)) return this.importFilm(slug, file, options);
    return { asset: await this.importFile(slug, file, options) };
  }

  async importFile(slug: string, source: string, options: FileOptions): Promise<Asset> {
    const wantedName = cleanFileName(options.name ?? path.basename(source));
    const extension = extensionOf(wantedName);
    const kind = kindOfExtension(extension);
    if (!kind) {
      throw new Error(
        `Can't import .${extension || "?"} files. Supported: ${IMPORTABLE.join(", ")}, and .html for film pages.`,
      );
    }
    const folder = path.join(this.store.get(slug).dir, "media");
    const name = findFreeName(folder, wantedName);
    const target = path.join(folder, name);
    if (options.move) fs.renameSync(source, target);
    else fs.copyFileSync(source, target, fs.constants.COPYFILE_FICLONE);

    let details: Partial<Asset>;
    try {
      details = await readDetails(target, kind);
    } catch (error) {
      fs.rmSync(target, { force: true });
      throw new Error(`${wantedName}: ${(error as Error).message}`, { cause: error });
    }
    const asset = { kind, name, file: name, ...details };
    const [added] = this.store.commit(slug, [{ op: "addAsset", asset }], {
      by: options.by,
      label: `Import ${name}`,
    });
    return added;
  }

  /** A film page stays where it is, so that edits to it show up here. */
  private async importFilm(
    slug: string,
    typedPath: string,
    { by, root: typedRoot }: PathOptions,
  ): Promise<ImportAnswer> {
    const file = fs.realpathSync(typedPath);
    const root = fs.realpathSync(typedRoot || path.dirname(path.dirname(file)));
    if (!file.startsWith(root + path.sep)) {
      throw new Error("The page must be inside its root folder.");
    }
    const name = path.basename(file, ".html");
    const page = path.relative(root, file);
    const { dir, data } = this.store.get(slug);
    const { assets } = data;
    this.filmFolders.allow(dir, root);
    const existing = assets.find(
      (asset) => asset.kind === "film" && asset.root === root && asset.page === page,
    );
    if (existing) {
      return { film: existing, audio: assets.find((asset) => asset.name === `${name}.wav`) };
    }

    const film = await this.addFilm(slug, { kind: "film", name, root, page, dur: 1 }, by);
    const soundtrack = path.join(root, "out", `${name}.wav`);
    const audio = fs.existsSync(soundtrack)
      ? await this.importFile(slug, soundtrack, { by })
      : null;
    return { film, audio };
  }

  private async addFilm(slug: string, asset: Omit<Asset, "id">, by: Author): Promise<Asset> {
    const [added] = this.store.commit(slug, [{ op: "addAsset", asset }], {
      by,
      label: `Import ${asset.name}`,
    });
    const { id } = added;
    try {
      const details = await this.inspectFilm(slug, added);
      const patch = { ...details, dur: details.frames / details.fps };
      const [film] = this.store.commit(slug, [{ op: "updateAsset", id, patch }], {
        by,
        key: `film${id}`,
      });
      return film;
    } catch (error) {
      this.store.commit(slug, [{ op: "deleteAsset", id }], { by });
      throw new Error(
        `${asset.name} did not draw a frame: ${(error as Error).message}. A film page must answer ?render=0,1,2 by drawing each frame and posting it to /frame/N.`,
        { cause: error },
      );
    }
  }
}

const extensionOf = (name: string): string => path.extname(name).slice(1).toLowerCase();

const cleanFileName = (name: string): string =>
  name.replace(/[^\w.\- ]+/g, "_").replace(/^\.+/, "");

function findFreeName(folder: string, wanted: string): string {
  let name = wanted;
  for (let n = 2; fs.existsSync(path.join(folder, name)); n++) {
    name = wanted.replace(/(\.\w+)$/, `-${n}$1`);
  }
  return name;
}

async function readDetails(file: string, kind: AssetKind): Promise<Partial<Asset>> {
  if (kind === "font") return { family: guessFontFamily(path.basename(file)) };
  if (extensionOf(file) === "svg") return {};
  const info = await probe(file);
  if (kind === "image") return { w: info.w, h: info.h };
  if (kind === "video" && !info.w) throw new Error("no picture in this file");
  if (kind === "audio" && !info.hasAudio) throw new Error("no sound in this file");
  return info;
}

/** "PlayfairDisplay-Variable.woff2" is the family "Playfair Display". */
export const guessFontFamily = (fileName: string): string =>
  fileName
    .replace(/\.\w+$/, "")
    .replace(/[-_](variable|regular|vf).*$/i, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[-_]/g, " ")
    .trim();

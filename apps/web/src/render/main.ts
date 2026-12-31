/** The page that previews and exports are drawn in. The server drives it from outside. */
import type { RendererPage } from "@cutroom/contracts/runtime";
import { Player } from "@cutroom/player/player";
import type {} from "@cutroom/player/runtime/globals";
import { findTextOnScreen } from "@cutroom/player/textOnScreen";
import { query } from "../lib/dom.ts";
import { synthesize } from "./synthesize.ts";

const FRAME_TIMEOUT = 30_000;

let player: Player | undefined;

function requirePlayer(): Player {
  if (!player) throw new Error("No project is loaded");
  return player;
}

const renderer: RendererPage = {
  async load(project, only, snapshot) {
    if (player?.snapshot !== snapshot) {
      const root = query("#root");
      root.textContent = "";
      player = new Player(root, { mode: "render", snapshot });
    }
    player.only = only;
    player.load(project);
    await player.fonts;
  },

  async seek(time) {
    let timer: number | undefined;
    const timedOut = new Promise<never>((_resolve, reject) => {
      timer = window.setTimeout(
        () => reject(new Error("this frame took more than 30 s to draw")),
        FRAME_TIMEOUT,
      );
    });
    try {
      await Promise.race([requirePlayer().seek(time), timedOut]);
    } finally {
      clearTimeout(timer);
    }
  },

  problems: () =>
    requirePlayer()
      .views()
      .flatMap(([clip, view]) =>
        (view?.sceneRuntime?.()?.errors ?? []).map((message) => ({ clip, message })),
      ),

  layers: (clip) => requirePlayer().sceneRuntime(clip)?.layers() ?? [],

  texts: () => findTextOnScreen(requirePlayer()),

  filmInfo(clip) {
    const film = requirePlayer().view(clip)?.frame?.contentWindow?.__cutroomFilm;
    if (!film) throw new Error("the film page did not load");
    return film.info();
  },

  synthesize,
};

declare global {
  interface Window {
    __cutroomRenderer: RendererPage;
  }
}
window.__cutroomRenderer = renderer;

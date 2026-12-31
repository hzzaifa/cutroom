import type { FilmInfo, SceneConfig, SceneRuntime } from "@cutroom/contracts/runtime";

export interface FilmRuntime {
  /** Resolves with the canvas the page drew this frame on. */
  seek(frame: number): Promise<HTMLCanvasElement | null>;
  info(): FilmInfo;
}

/** What a film page says about itself. */
export interface FilmDeclaration {
  width?: number;
  height?: number;
  fps?: number;
  frames?: number;
  seconds?: number;
  /** Named moments in seconds. */
  T?: Record<string, unknown>;
  /** Named moments, in beats when the page has a tempo. */
  at?: Record<string, unknown>;
  beat?: number;
  bpm?: number;
  beats?: number;
}

declare global {
  interface Window {
    __cutroomConfig: SceneConfig;
    __cutroomScene?: SceneRuntime;
    __cutroomFilm?: FilmRuntime;
    FILM?: FilmDeclaration;
  }
}

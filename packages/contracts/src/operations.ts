/**
 * Every change to a project is a list of these operations, whether a person or an agent made it.
 * That is what lets both share one undo history.
 */
import type { Asset, Clip, Marker, Note, PropValue, Track, TrackKind } from "./project.ts";

type Nullable<T> = { [K in keyof T]?: T[K] | null };

/** Fields to change on a clip. `null` removes a field; props, style and keyframes are merged. */
export type ClipPatch = Nullable<Omit<Clip, "id" | "type" | "props" | "style" | "keyframes">> & {
  props?: Record<string, PropValue | null> | null;
  style?: Nullable<NonNullable<Clip["style"]>> | null;
  keyframes?: Nullable<NonNullable<Clip["keyframes"]>> | null;
};

/** A new clip. `track` may be a track's name, `asset` a file name; the rest has defaults. */
export type ClipInput = ClipPatch & { type?: Clip["type"] };

export type StylePatch = Record<string, string | number | null>;

export interface LayerEdit {
  text?: string | null;
  style?: StylePatch;
  remove?: boolean;
}

export interface ClipMove {
  id: string;
  start: number;
  track?: string;
}

export interface ProjectPatch {
  name?: string;
  width?: number;
  height?: number;
  fps?: number;
  background?: string;
  markers?: Marker[];
}

export type TrackPatch = Partial<Pick<Track, "name" | "muted" | "hidden" | "locked">> & {
  index?: number;
};

export type NotePatch = Partial<Pick<Note, "text" | "done" | "reply" | "t">>;

/** Each operation's input and what it returns. */
export interface OperationMap {
  addClip: { input: { clip: ClipInput }; output: Clip };
  updateClip: {
    input: {
      id: string;
      patch: ClipPatch;
      /** Also move everything after the clip when its length changes. */
      ripple?: boolean;
    };
    output: Clip;
  };
  moveClips: { input: { moves: ClipMove[] }; output: Clip[] };
  deleteClips: { input: { ids: string[]; ripple?: boolean }; output: number };
  splitClip: { input: { id: string; t: number }; output: Clip };
  duplicateClip: { input: { id: string; start?: number; patch?: ClipPatch }; output: Clip };

  addTrack: { input: { kind?: TrackKind; name?: string; index?: number }; output: Track };
  updateTrack: { input: { id: string; patch: TrackPatch }; output: Track };
  deleteTrack: { input: { id: string }; output: void };

  updateProject: { input: { patch: ProjectPatch }; output: void };

  writeScene: { input: { name: string; html: string }; output: string };
  deleteScene: { input: { name: string }; output: void };
  /** Name the scene directly, or name the clip that shows it. */
  editLayer: {
    input: LayerEdit & { n: number; scene?: string; clip?: string };
    output: void;
  };

  addAsset: { input: { asset: Omit<Asset, "id"> }; output: Asset };
  updateAsset: { input: { id: string; patch: Partial<Asset> }; output: Asset };
  deleteAsset: { input: { id: string }; output: void };

  addNote: { input: { text: string; t?: number; clip?: string; by?: string }; output: Note };
  updateNote: { input: { id: string; patch: NotePatch }; output: Note };
  deleteNote: { input: { id: string }; output: void };
}

export type OperationName = keyof OperationMap;

export type OperationOf<Name extends OperationName> = { op: Name } & OperationMap[Name]["input"];

export type Operation = { [Name in OperationName]: OperationOf<Name> }[OperationName];

/** What applying a list of operations returns: one result per operation, in order. */
export type OperationResults<Ops extends readonly Operation[]> = {
  -readonly [I in keyof Ops]: OperationMap[Ops[I]["op"]]["output"];
};

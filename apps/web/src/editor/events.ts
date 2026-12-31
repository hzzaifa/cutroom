/** What the parts of the editor tell each other. */
interface EditorEvents {
  /** The project changed. */
  change: { isFirst: boolean };
  select: undefined;
  /** The playhead moved. */
  time: undefined;
  /** Playback started or stopped. */
  play: undefined;
  /** The panes changed size. */
  layout: undefined;
  /** A scene on screen finished loading, so its layers can be read. */
  sceneReady: undefined;
  /** Zoom the timeline by this factor. */
  zoom: number;
  /** Point out clips that an agent changed. */
  pulse: string[];
}

type EventName = keyof EditorEvents;
type Listener<Name extends EventName> = (detail: EditorEvents[Name]) => void;

const listeners: { [Name in EventName]?: Listener<Name>[] } = {};

export function on<Name extends EventName>(name: Name, listener: Listener<Name>): void {
  const list = (listeners[name] ?? []) as Listener<Name>[];
  Object.assign(listeners, { [name]: [...list, listener] });
}

export function emit<Name extends EventName>(
  name: Name,
  ...[detail]: EditorEvents[Name] extends undefined ? [] : [EditorEvents[Name]]
): void {
  const list = (listeners[name] ?? []) as Listener<Name>[];
  for (const listener of list) listener(detail as EditorEvents[Name]);
}

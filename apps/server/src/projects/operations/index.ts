import type { Operation } from "@cutroom/contracts/operations";
import { assetHandlers } from "./assets.ts";
import { clipHandlers } from "./clips.ts";
import type { EditContext, Handlers } from "./handler.ts";
import { noteHandlers } from "./notes.ts";
import { sceneHandlers } from "./scenes.ts";
import { settingsHandlers } from "./settings.ts";
import { trackHandlers } from "./tracks.ts";

const handlers: Handlers = {
  ...clipHandlers,
  ...trackHandlers,
  ...settingsHandlers,
  ...sceneHandlers,
  ...assetHandlers,
  ...noteHandlers,
};

export function applyOperation(context: EditContext, operation: Operation): unknown {
  if (!Object.hasOwn(handlers, operation.op)) {
    throw new Error(`Unknown operation "${operation.op}"`);
  }
  const handler = handlers[operation.op] as (context: EditContext, input: Operation) => unknown;
  return handler(context, operation);
}

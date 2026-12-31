import type { OperationMap, OperationName } from "@cutroom/contracts/operations";
import type { OpenProject } from "../openProject.ts";

export interface EditContext {
  project: OpenProject;
  /** Clips to point out in the editor. */
  touched: Set<string>;
}

export type Handler<Name extends OperationName> = (
  context: EditContext,
  input: OperationMap[Name]["input"],
) => OperationMap[Name]["output"];

export type Handlers<Names extends OperationName = OperationName> = {
  [Name in Names]: Handler<Name>;
};

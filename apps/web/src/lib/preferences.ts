/**
 * How the editor looks, such as its theme. The server keeps it, because every project has an address
 * of its own and the browser would remember it for each one separately.
 */
import type { Preference } from "@cutroom/contracts/api";
import { api } from "./api.ts";

/** The server writes them into the page, so that they are there from the start. */
const values = JSON.parse(document.querySelector("#preferences")?.textContent ?? "{}") as Partial<
  Record<Preference, string>
>;

export const readPreference = (name: Preference): string | undefined => values[name];

/** Another window may have changed it. */
export function acceptPreference(name: Preference, value: string | null): void {
  if (value === null) delete values[name];
  else values[name] = value;
}

export function savePreference(name: Preference, value: string | null): void {
  acceptPreference(name, value);
  /* Not worth a message: the page already looks as it should. */
  api.savePreference({ name, value }).catch(() => {});
}

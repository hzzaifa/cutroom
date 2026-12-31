import type { Preference } from "@cutroom/contracts/api";
import { readPreference, savePreference } from "./preferences.ts";

/** Names that the editor remembers, such as which panels are hidden. */
export function rememberedSet(key: Preference) {
  const names = new Set<string>(JSON.parse(readPreference(key) ?? "[]") as string[]);
  return {
    has: (name: string): boolean => names.has(name),
    set(name: string, isIn: boolean): void {
      if (isIn) names.add(name);
      else names.delete(name);
      savePreference(key, JSON.stringify([...names]));
    },
  };
}

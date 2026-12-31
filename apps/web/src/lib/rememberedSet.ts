/** Names that this browser remembers, such as which panels are hidden. */
export function rememberedSet(key: string) {
  const names = new Set<string>(JSON.parse(localStorage.getItem(key) ?? "[]") as string[]);
  return {
    has: (name: string): boolean => names.has(name),
    set(name: string, isIn: boolean): void {
      if (isIn) names.add(name);
      else names.delete(name);
      localStorage.setItem(key, JSON.stringify([...names]));
    },
  };
}

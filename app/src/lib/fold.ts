// Search as people type it: no accents, no capitals ("lea" finds "Léa", "coeur" finds "Cœur").
export function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/ß/g, "ss")
    .replace(/ø/g, "o")
    .trim();
}

/** Whether any of `texts` contains `query` (an empty query matches everything). */
export function matches(query: string, ...texts: (string | null | undefined)[]): boolean {
  const q = fold(query);
  return !q || texts.some((t) => t && fold(t).includes(q));
}

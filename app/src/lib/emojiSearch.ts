// Finding an emoji by its name, in English and French whatever the app's language. With its word
// list (~70 KB compressed) this is a file of its own, loaded when the emoji panel opens.
import data from "./emojiNames.json";
import { fold } from "./fold";
import { locale } from "./i18n/index.svelte";

type Entry = { emoji: string; label: string; names: string[]; tags: string[] };
let all: Entry[] | null = null;

const entries = () =>
  (all ??= (data.emoji as string[][]).map(([emoji, en, fr, tags]) => ({
    emoji,
    label: locale.startsWith("fr") ? fr : en,
    names: [fold(en), fold(fr)],
    tags: fold(tags).split("|"),
  })));

/** The ones people use most, most used first: ahead of those that fit about as well. */
const COMMON = new Map(
  [...new Intl.Segmenter().segment("😂❤️😍🤣😊🙏💕😭😘👍😅👏😁🔥💔💖💙😢🤔😆🙄💪😉👌🤗💜😔😎😇🌹🤦🎉✌️✨🤷😱🌸🙌😋💚😏💛🙂🤩😄😀🖤😃💯🙈😴🥳🥰😡👋🎂🍕🍺☕🐱🐶☀️🎁⚽🏠🚗✅❌")].map((s, i) => [s.segment, 1.5 - i / 1000]),
);

const parts = (text: string) => text.split(/[\s:,'()-]+/);

/** How well one word fits (lower is better), null = not at all. */
function fit(word: string, e: Entry): number | null {
  const names = e.names.flatMap(parts);
  if (e.names.includes(word)) return 0;
  if (names.includes(word)) return 1;
  if (e.tags.includes(word)) return 2;
  if (names.some((n) => n.startsWith(word))) return 3;
  const tags = e.tags.flatMap(parts);
  if (tags.some((t) => t.startsWith(word))) return 4;
  // Inside a word ("anniv" is a start, "gateau" in "gateaux" too): only once it says something.
  if (word.length >= 4 && [...e.names, ...e.tags].some((t) => t.includes(word))) return 5;
  return null;
}

/** The emoji whose names or keywords have every word typed, best first. */
export function searchEmoji(query: string, max = 120): { emoji: string; label: string }[] {
  const words = parts(fold(query)).filter(Boolean);
  if (!words.length) return [];
  const found: { e: Entry; score: number }[] = [];
  for (const e of entries()) {
    let score = 0;
    for (const word of words) {
      const f = fit(word, e);
      if (f === null) {
        score = -1;
        break;
      }
      score += f;
    }
    if (score >= 0) found.push({ e, score: score - (COMMON.get(e.emoji) ?? 0) });
  }
  // (A stable sort: equal ones stay in the usual emoji order.)
  return found.sort((a, b) => a.score - b.score).slice(0, max).map(({ e }) => ({ emoji: e.emoji, label: e.label }));
}

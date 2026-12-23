// Remakes src/lib/emojiNames.json, what the emoji panel searches: every emoji with its English and
// French name and keywords. Source: the npm package emojibase-data (MIT; its texts come from
// Unicode CLDR), unpacked somewhere:   node scripts/emoji-names.mjs <folder of emojibase-data>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const from = process.argv[2];
if (!from) throw new Error("usage: node scripts/emoji-names.mjs <folder of emojibase-data>");
const read = (path) => JSON.parse(readFileSync(join(from, path), "utf8"));
const fr = new Map(read("fr/data.json").map((e) => [e.hexcode, e]));

/** Newer ones are empty boxes on phones and computers a few years old. */
const NEWEST = 15;
/** Skin tones and hair on their own. */
const COMPONENTS = 2;
/** What people type and the official lists lack. */
const EXTRA = {
  "😂": "ptdr xptdr", "🤣": "mdr ptdr lol", "😅": "oups", "😘": "bisou bisous", "😭": "snif", "❤️": "love coeur", "🙏": "svp stp please merci",
  "👍": "ok top like", "👌": "ok nickel", "🔥": "feu lit", "🥳": "anniv", "🎂": "anniv", "🎉": "bravo felicitations congrats", "🤷": "bof jsp idk", "🍻": "apero sante cheers", "🥂": "apero sante cheers", "💪": "force courage", "🍟": "frites",
};
const spaces = (text) => text.replace(/[\u00a0\u202f]/g, " ").replace(/’/g, "'");

const emoji = read("en/data.json")
  .filter((e) => e.version <= NEWEST && e.group !== undefined && e.group !== COMPONENTS)
  .sort((a, b) => a.order - b.order)
  .map((e) => {
    const f = fr.get(e.hexcode);
    const tags = new Set([...(e.tags ?? []), ...(f?.tags ?? []), ...(EXTRA[e.emoji]?.split(" ") ?? [])].map(spaces));
    return [e.emoji, spaces(e.label), spaces(f?.label ?? e.label), [...tags].join("|")];
  });
const { version } = read("package.json");
writeFileSync(
  new URL("../src/lib/emojiNames.json", import.meta.url),
  `{"source":"emojibase-data ${version}, see emojiNames.LICENSE.txt","emoji":[\n${emoji.map((e) => JSON.stringify(e)).join(",\n")}\n]}\n`,
);
console.log(emoji.length, "emoji");

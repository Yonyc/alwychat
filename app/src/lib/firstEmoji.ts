// The first emoji in what someone typed, whole (flags and skin tones are several characters);
// null when there is none ("ok" isn't a reaction).
const segments = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function firstEmoji(text: string): string | null {
  for (const { segment } of segments.segment(text)) {
    // Pictures, flags and keycaps (1️⃣).
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}|\u20E3/u.test(segment)) return segment;
  }
  return null;
}

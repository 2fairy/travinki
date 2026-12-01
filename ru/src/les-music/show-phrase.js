// One shared, absolute musical clock. Arrangement changes do not restart it.
const sections = [
  ['statement', 0, 4],
  ['answer', 4, 8],
  ['development', 8, 12],
  ['breath', 12, 14],
  ['return', 14, 16],
];

export function showPhrase(beat) {
  const safeBeat = Number.isFinite(beat) ? Math.max(0, beat) : 0;
  const phraseBeat = safeBeat % 64;
  const bar = Math.floor(safeBeat / 4);
  const localBar = Math.floor(phraseBeat / 4);
  const index = sections.findIndex(([, start, end]) => localBar >= start && localBar < end);
  return {
    section: sections[index][0], index, bar, localBar,
    beatInPhrase: phraseBeat,
    beatInBar: phraseBeat % 4,
    phrase: Math.floor(safeBeat / 64),
  };
}

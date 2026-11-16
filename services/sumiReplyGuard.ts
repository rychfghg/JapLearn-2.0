const privateEvaluation = /\bcall\s*[:：]|evaluate[\s_-]*conversation[\s_-]*turn|\b(?:assessment|context[\s_-]*score|japanese[\s_-]*attempted|improvement[\s_-]*area)\s*["']?\s*[:：]/i;
const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
const SENTENCE_END = /[。！？.!?]+/gu;

/**
 * Streaming check for Talk with Sumi. Given the transcript received so far,
 * returns the character index where unsafe output begins (a spoken private
 * evaluation, or a repeat of an earlier sentence), or -1 if everything is safe.
 * Runs on every transcript chunk so playback can be stopped right away.
 */
export function firstUnsafeIndex(text: string): number {
  const leak = text.search(privateEvaluation);
  let cut = leak;
  const seen: string[] = [];
  let start = 0;
  const pieces: Array<{ at: number; text: string; done: boolean }> = [];
  for (const match of text.matchAll(SENTENCE_END)) {
    const end = (match.index ?? 0) + match[0].length;
    pieces.push({ at: start, text: text.slice(start, end), done: true });
    start = end;
  }
  if (start < text.length) pieces.push({ at: start, text: text.slice(start), done: false });
  for (const piece of pieces) {
    const norm = normalize(piece.text);
    if (!norm) continue;
    const at = piece.at + (piece.text.length - piece.text.trimStart().length);
    // A finished sentence identical to an earlier one, or an unfinished one that
    // is clearly starting the same earlier sentence again.
    const repeat = piece.done
      ? seen.includes(norm) && norm.length >= 2
      : norm.length >= 6 && seen.some(previous => previous.startsWith(norm));
    if (repeat) { cut = cut < 0 ? at : Math.min(cut, at); break; }
    if (piece.done) seen.push(norm);
  }
  return cut;
}

/** Final check for a whole reply: returns the safe text, or '' if nothing safe remains. */
export function safeSumiReply(text: string): string {
  const unsafe = firstUnsafeIndex(text);
  return (unsafe < 0 ? text : text.slice(0, unsafe)).trim();
}

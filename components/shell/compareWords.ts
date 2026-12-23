/** Align unchanged words in order so repeated callsigns and numbers do not
 * hide edits. Preserve every space and punctuation mark from the transcript. */
export function compareWords(original: string, corrected: string, mode: "literal" | "listening" = "literal") {
  const a = original.split(/(\s+)/);
  const b = corrected.split(/(\s+)/);
  const left = new Set<number>();
  const right = new Set<number>();
  // A pathological run-on turn still has a readable side-by-side view.
  if (a.length * b.length > 64_000) return { a, b, left, right, limited: true };
  // Learners hear neither capitalization nor sentence punctuation. Never
  // convert a number or remove an internal decimal, sign or runway suffix.
  const spoken = (word: string) => word.toLowerCase().replace(/([a-z0-9])[.,!?]$/, "$1");
  const x = mode === "listening" ? a.map(spoken) : a;
  const y = mode === "listening" ? b.map(spoken) : b;
  const lengths = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 2) {
    for (let j = b.length - 1; j >= 0; j -= 2) {
      lengths[i][j] = x[i] === y[j]
        ? 1 + (lengths[i + 2]?.[j + 2] ?? 0)
        : Math.max(lengths[i + 2]?.[j] ?? 0, lengths[i][j + 2] ?? 0);
    }
  }
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (x[i] === y[j]) {
      i += 2;
      j += 2;
    } else if (j >= b.length || (i < a.length &&
      (lengths[i + 2]?.[j] ?? 0) >= (lengths[i][j + 2] ?? 0))) {
      left.add(i);
      i += 2;
    } else {
      right.add(j);
      j += 2;
    }
  }
  return { a, b, left, right, limited: false };
}

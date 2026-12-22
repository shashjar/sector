/** Align unchanged words in order so repeated callsigns and numbers do not
 * hide edits. Preserve every space and punctuation mark from the transcript. */
export function compareWords(original: string, corrected: string) {
  const a = original.split(/(\s+)/);
  const b = corrected.split(/(\s+)/);
  const left = new Set<number>();
  const right = new Set<number>();
  // A pathological run-on turn still has a readable side-by-side view.
  if (a.length * b.length > 64_000) return { a, b, left, right };
  const lengths = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i -= 2) {
    for (let j = b.length - 1; j >= 0; j -= 2) {
      lengths[i][j] = a[i] === b[j]
        ? 1 + (lengths[i + 2]?.[j + 2] ?? 0)
        : Math.max(lengths[i + 2]?.[j] ?? 0, lengths[i][j + 2] ?? 0);
    }
  }
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (a[i] === b[j]) {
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
  return { a, b, left, right };
}

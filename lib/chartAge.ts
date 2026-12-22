/** Elapsed time since the stated event, independent of local midnight or
 * daylight saving. Do not imply the age of individual features or tiles. */
export function elapsedSince(start: number, now: number) {
  if (!now || !Number.isFinite(now) || !Number.isFinite(start) || now < start) return null;
  const hours = Math.floor((now - start) / 3_600_000);
  if (hours < 1) return "less than 1 hour";
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? "" : "s"}`;
}

export function cycleAge(start: number, end: number, now: number) {
  if (!now || !Number.isFinite(now) || !Number.isFinite(start) || !Number.isFinite(end) || start >= end) {
    return "Cycle age unknown";
  }
  if (now < start) return "Before cycle";
  const age = elapsedSince(start, now);
  return now >= end ? `Past cycle · ${age} since start` : `Cycle age · ${age}`;
}

/** Use the observation or issue time, never the HTTP fetch time. */
export function reportAge(epoch: number, now: number): string {
  const minutes = Math.floor((now - epoch) / 60_000);
  if (!Number.isFinite(minutes) || minutes < 0) return "Age unknown";
  if (minutes === 0) return "Less than 1 min ago";
  if (minutes < 60) return `${minutes} min ago`;
  const fraction = minutes % 60;
  return `${Math.floor(minutes / 60)} hr${fraction ? ` ${fraction} min` : ""} ago`;
}

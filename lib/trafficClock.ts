/**
 * How far this device's clock is ahead of the server's, in milliseconds.
 *
 * The server stamps a picture with its own time and the map ages it with the
 * device's. A device half a minute fast would expire every aircraft on arrival,
 * and a slow one would keep a silent aircraft on the map long after it expired.
 *
 * Each response limits what the difference can be. It arrived after everything
 * the server had already stamped, and was requested before the server finished
 * answering. Keep the previous estimate unless those limits rule it out, then
 * use the closest estimate compatible with the available headers.
 */
export function clockOffset(
  previous: number,
  exchange: {
    /** Device time when the request left and when its headers arrived. */
    sentAt: number;
    receivedAt: number;
    /** Server time on the picture. */
    fetchedAt: number;
    headers: Headers;
  },
): number {
  const { sentAt, receivedAt, fetchedAt, headers } = exchange;
  const date = Date.parse(headers.get("date") ?? "");
  const most = receivedAt - (date > fetchedAt ? date : fetchedAt);
  // Without the header, a slow connection and a fast clock look the same.
  if (Number.isNaN(date)) return Math.min(previous, most);

  // Date drops the fraction of a second. A CDN may resend the original Date
  // with a whole-second Age, or a current Date. Allowing for both covers either.
  const age = headers.get("age");
  const apparent = sentAt - date - 1000;
  // With no Age, a retained Date inside our five-second CDN window is
  // insufficient evidence to start correcting a fast clock.
  if (age === null && apparent - previous <= 5000) return Math.min(previous, most);
  const cachedMs = age === null ? 0 : (Math.max(0, Number(age) || 0) + 1) * 1000;
  const least = apparent - cachedMs;
  return Math.min(Math.max(previous, least), most);
}

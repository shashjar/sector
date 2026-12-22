import type { Frequency } from "./airspace";
import { catalog } from "./receiverCatalog";

export interface Feed {
  /** LiveATC mount name — the path segment on their stream host. */
  mount: string;
  /** Airport identifier, matching the `ident` on airport features. */
  airport: string;
  /** Airport and position for the tuner and transcript context. */
  label: string;
  positions: string;
  mhz: readonly number[];
  /** Listed offline on the directory review date. Availability can change. */
  down?: boolean;
  backups?: readonly string[];
}

export const FEEDS: Feed[] = Object.entries(catalog).flatMap(([airport, receivers]) =>
  receivers.map(([positions, mount, mhz, options]) => ({
    airport, positions, mount, mhz,
    label: airport + " " + positions.replaceAll(", ", " + "),
    ...options,
  })),
);

export function receiverChannels(feed: Feed) {
  return feed.mhz.map(value => value.toFixed(3)).join(" · ");
}

/** Some sectors are identified by their frequency in the position name. */
export function receiverSubtitle(feed: Feed) {
  const channels = receiverChannels(feed);
  return feed.mhz.length === 1 && feed.positions.endsWith(channels) ? "" : channels;
}

/** Prefer a dedicated receiver to a scanner for a specific channel. */
export function receiverForChannel(feeds: readonly Feed[], mhz: number) {
  let best: Feed | undefined;
  for (const feed of feeds) {
    if (!feed.down && feed.mhz.includes(mhz) && (!best || feed.mhz.length < best.mhz.length)) best = feed;
  }
  return best;
}

const BY_AIRPORT = new Map<string, Feed[]>();
const BY_MOUNT = new Map<string, Feed>();
for (const feed of FEEDS) {
  BY_AIRPORT.set(feed.airport, [...(BY_AIRPORT.get(feed.airport) ?? []), feed]);
  // Older shared links and recent choices can name a now-secondary mount.
  BY_MOUNT.set(feed.mount, feed);
  for (const backup of feed.backups ?? []) BY_MOUNT.set(backup, feed);
}

export function feedsFor(airport: string): Feed[] {
  return BY_AIRPORT.get(airport) ?? [];
}

export function findFeed(mount: string): Feed | undefined {
  return BY_MOUNT.get(mount);
}

/** Airports with at least one feed, for the headphone badge on the scope. */
export const AIRPORTS_WITH_FEEDS = [...BY_AIRPORT.keys()];

/** Civil VHF COM range used by the grounding API. */
export function isAirbandFrequency(mhz: number): boolean {
  return mhz >= 118 && mhz <= 136.975;
}

/** US COM uses 25 kHz spacing, or 40 channels per MHz. */
export function isComChannel(mhz: number): boolean {
  return isAirbandFrequency(mhz) && Number.isInteger(mhz * 40);
}

/**
 * FAA-published ATIS and automated weather can also be heard on NAV.
 * Keep these and military ATIS visible without suggesting COM handoffs.
 */
export function isPublishedFrequency({ type, mhz }: Frequency): boolean {
  if (isComChannel(mhz)) return true;
  if (mhz >= 108 && mhz <= 117.95 && Number.isInteger(mhz * 20)) {
    return type === "ATIS" || type === "ASOS" || type === "AWOS";
  }
  return type === "ATIS" && Number.isInteger(mhz * 40) &&
    ((mhz >= 138 && mhz < 144) || (mhz >= 225 && mhz < 400));
}

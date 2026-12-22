import { useSyncExternalStore } from "react";

import { findFeed, type Feed } from "@/lib/feeds";

export const RECENT_LIMIT = 6;
const KEY = "sector.savedAirports.v1";

interface Library {
  favorites: string[];
  recent: string[];
}

const empty: Library = { favorites: [], recent: [] };
let snapshot: Library | undefined;
const listeners = new Set<() => void>();

function identifiers(value: unknown, valid: (id: string) => boolean) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === "string" && valid(id)))];
}

function read(): Library {
  if (snapshot) return snapshot;
  try {
    const value = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    snapshot = {
      favorites: identifiers(value?.favorites, (id) => /^[A-Z0-9-]{1,12}$/.test(id)),
      recent: [...new Set(identifiers(value?.recent, id => !!findFeed(id))
        .map(id => findFeed(id)!.mount))].slice(0, RECENT_LIMIT),
    };
  } catch {
    snapshot = empty;
  }
  return snapshot;
}

function refresh(event: StorageEvent) {
  if (event.key !== null && event.key !== KEY) return;
  snapshot = undefined;
  for (const notify of listeners) notify();
}

function subscribe(notify: () => void) {
  if (!listeners.size) window.addEventListener("storage", refresh);
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
    if (!listeners.size) window.removeEventListener("storage", refresh);
  };
}

function update(value: Library) {
  snapshot = value;
  try {
    if (value.favorites.length || value.recent.length) window.localStorage.setItem(KEY, JSON.stringify(value));
    else window.localStorage.removeItem(KEY);
  } catch {
    // Keep the library usable for this visit when storage is unavailable.
  }
  for (const notify of listeners) notify();
}

export function useSavedAirports() {
  return useSyncExternalStore(subscribe, read, () => empty);
}

export function toggleFavorite(ident: string) {
  const { favorites, recent } = read();
  const next = favorites.includes(ident) ? favorites.filter((id) => id !== ident) : [ident, ...favorites];
  update({ favorites: next, recent });
}

/** Record only the mount a listener chose. A receiver may combine channels. */
export function rememberReceiver({ mount }: Feed) {
  if (!findFeed(mount)) return;
  const { favorites, recent } = read();
  const next = [mount, ...recent.filter((id) => id !== mount)].slice(0, RECENT_LIMIT);
  update({ favorites, recent: next });
}

export function clearRecent() {
  update({ favorites: read().favorites, recent: [] });
}

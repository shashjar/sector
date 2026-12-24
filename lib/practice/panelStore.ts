import { validMarkers, type Marker } from "./panel";
import { readPanelPhoto, type Photo } from "./panelPhoto";

// Old records have no write identity. Retain their original contents in this
// tab for comparison until the first explicit save. Never migrate on read.
type Legacy = { image: ArrayBuffer | Blob; markers: Marker[] };
export type PanelEntry = { name: string; revision: string | Legacy | null };

export interface Panel {
  name: string;
  photo: Photo;
  markers: Marker[];
  revision?: PanelEntry["revision"];
}

export class PanelChanged extends Error {}

const STORE = "panels";
const DATABASE = "sector-panel-practice";
const legacyReadLimitMs = 5000;

/** Resolve only once IndexedDB commits the write, including quota checks. */
function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => () => T) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const transaction = db.transaction(STORE, mode);
        const result = work(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(result());
        transaction.onabort = () => reject(transaction.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

function revisionOf(record: { revision?: unknown; markers?: unknown; bytes?: unknown; blob?: unknown } | undefined) {
  if (!record) return null;
  const image = record.bytes instanceof ArrayBuffer ? record.bytes : record.blob;
  if (!(image instanceof ArrayBuffer || image instanceof Blob && image.type === "image/jpeg") ||
      !validMarkers(record.markers)) return null;
  if (typeof record.revision === "string" && record.revision) return record.revision;
  if (record.revision !== undefined) return null;
  return { image, markers: record.markers };
}

async function hasLibrary() {
  return !indexedDB.databases || (await indexedDB.databases()).some(db => db.name === DATABASE);
}

/** The aircraft photo picker only needs the names. */
export async function listPanels() {
  if (!await hasLibrary()) return [];
  return run("readonly", store => {
    const keys = store.getAllKeys();
    return () => keys.result.filter((name): name is string => typeof name === "string");
  });
}

export async function panelLibrary() {
  if (!await hasLibrary()) return [];
  return run("readonly", store => {
    const entries: PanelEntry[] = [];
    // Release each versioned photo after reading its revision.
    const read = store.openCursor();
    read.onsuccess = () => {
      const cursor = read.result;
      if (!cursor) return;
      if (typeof cursor.key === "string") entries.push({ name: cursor.key, revision: revisionOf(cursor.value) });
      cursor.continue();
    };
    return () => entries;
  });
}

export async function loadPanel(name: string): Promise<Panel> {
  const record = await run("readonly", store => {
    const read = store.get(name);
    return () => read.result;
  });
  const revision = revisionOf(record);
  const blob = record?.bytes instanceof ArrayBuffer
    ? new Blob([record.bytes], { type: "image/jpeg" }) : record?.blob;
  if (!revision || !(blob instanceof Blob) || blob.type !== "image/jpeg" || !validMarkers(record.markers)) {
    throw new Error("This saved panel is unavailable.");
  }
  return { name, revision, photo: await readPanelPhoto(blob, true), markers: structuredClone(record.markers) };
}

function sameBytes(a: ArrayBuffer, b: ArrayBuffer) {
  if (a.byteLength !== b.byteLength) return false;
  const left = new Uint8Array(a);
  const right = new Uint8Array(b);
  for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) return false;
  return true;
}

function compare(store: IDBObjectStore, { name, revision }: PanelEntry, matched: () => void) {
  const read = store.get(name);
  read.onsuccess = () => {
    const current = revisionOf(read.result);
    if (!current || !revision) return;
    if (typeof revision === "string" || typeof current === "string") {
      if (revision === current) matched();
      return;
    }
    if (current.markers.length !== revision.markers.length || current.markers.some((marker, i) => {
      const original = revision.markers[i];
      return marker.label !== original.label || marker.size !== original.size ||
        marker.x !== original.x || marker.y !== original.y;
    })) return;
    const a = current.image;
    const b = revision.image;
    if (a instanceof ArrayBuffer && b instanceof ArrayBuffer) {
      if (sameBytes(a, b)) matched();
      return;
    }
    if (!(a instanceof Blob && b instanceof Blob) || a.type !== b.type || a.size !== b.size) return;

    // Blob reads can outlive this IDB event. Keep a cheap request pending
    // until we can continue in an active event of the same transaction.
    // A stalled file read must not keep the whole library write-locked.
    const deadline = performance.now() + legacyReadLimitMs;
    let equal: boolean | "failed" | undefined;
    void Promise.all([a.arrayBuffer(), b.arrayBuffer()]).then(
      ([x, y]) => { equal = sameBytes(x, y); },
      () => { equal = "failed"; },
    );
    function check() {
      if (equal === "failed" || performance.now() >= deadline) store.transaction.abort();
      else if (equal === undefined) store.getKey(name).onsuccess = check;
      else if (equal) matched();
    }
    check();
  };
}

/** For Remove all, verify both the full key set and every revision before clearing. */
async function modify(target: PanelEntry | PanelEntry[], write: (store: IDBObjectStore) => void) {
  const expected = Array.isArray(target) ? target : [target];
  const matched = await run("readwrite", store => {
    let written = false;
    let index = 0;
    function next() {
      if (index < expected.length) return compare(store, expected[index++], next);
      write(store);
      written = true;
    }
    if (Array.isArray(target)) {
      const count = store.count();
      count.onsuccess = () => {
        if (count.result === expected.length && new Set(expected.map(entry => entry.name)).size === count.result) next();
      };
    } else next();
    return () => written;
  });
  if (!matched) throw new PanelChanged();
}

export async function savePanel(panel: Panel, newName?: string): Promise<Panel> {
  const name = newName === undefined ? panel.name : newName.trim();
  if (!name || newName !== undefined && name === panel.name) throw new PanelChanged();
  // Private WebKit contexts can reject Blob values in IndexedDB.
  const revision = crypto.getRandomValues(new Uint32Array(3)).join("-");
  const record = { revision, bytes: await panel.photo.blob.arrayBuffer(), markers: panel.markers };
  if (newName !== undefined) {
    await run("readwrite", store => {
      store.add(record, name);
      return () => undefined;
    });
  } else {
    await modify({ name, revision: panel.revision ?? null }, store => store.put(record, name));
  }
  return { ...panel, name, revision };
}

export function removePanel(entry: PanelEntry) {
  return modify(entry, store => store.delete(entry.name));
}

/** After a second confirmation only. Unsupported records have no stable
 * identity. Consent covers whichever unreadable entry still has this name,
 * never a readable replacement. Remove all never uses this exception. */
export async function removeUnreadablePanel(name: string) {
  const removed = await run("readwrite", store => {
    const read = store.openCursor(name);
    let deleted = false;
    read.onsuccess = () => {
      if (!read.result || revisionOf(read.result.value) !== null) return;
      read.result.delete();
      deleted = true;
    };
    return () => deleted;
  });
  if (!removed) throw new PanelChanged();
}

export function clearPanels(entries: PanelEntry[]) {
  return modify(entries, store => store.clear());
}

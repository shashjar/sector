import { newId, parseProfile, reviewProfile, type Profile } from "./aircraftProfile";
import { readPanelPhoto, type Photo } from "./panelPhoto";

const database = "sector-aircraft-profiles";
const details = "profiles";
const images = "images";

export interface Stamp { id: string; version: string }
export interface AircraftSummary extends Stamp {
  identifier: string;
  model: string;
  savedAt: number;
  hasPhoto: boolean;
  flags: number;
}

interface Stored extends Stamp {
  profile: Profile;
  uniqueName: string;
  savedAt: number;
  hasPhoto: boolean;
}

export class ProfileChanged extends Error {}

// Separate stores keep photo bytes out of library listings. Every write or
// removal updates both stores in a single transaction, including quota failures.
function transaction<T>(
  mode: IDBTransactionMode,
  work: (records: IDBObjectStore, photos: IDBObjectStore) => () => T,
) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(database, 1);
    open.onupgradeneeded = () => {
      const records = open.result.createObjectStore(details, { keyPath: "id" });
      records.createIndex("identifier", "uniqueName", { unique: true });
      open.result.createObjectStore(images);
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction([details, images], mode);
        const result = work(tx.objectStore(details), tx.objectStore(images));
        tx.oncomplete = () => {
          try { resolve(result()); } catch (error) { reject(error); }
        };
        tx.onabort = () => reject(tx.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

function read(value: Stored | undefined) {
  const profile = parseProfile(value?.profile);
  if (!value || !profile || typeof value.id !== "string" || typeof value.version !== "string" ||
      typeof value.hasPhoto !== "boolean" || !Number.isFinite(value.savedAt)) return null;
  return { ...value, profile };
}

export async function listAircraft() {
  const entries: AircraftSummary[] = [];
  if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === database)) {
    return { entries, unreadable: false };
  }
  const all: Stored[] = await transaction("readonly", records => {
    const request = records.getAll();
    return () => request.result;
  });
  for (const item of all) {
    const record = read(item);
    if (!record) continue;
    const { id, version, savedAt, hasPhoto, profile } = record;
    const { identifier, model } = profile.aircraft;
    entries.push({ id, version, savedAt, hasPhoto, identifier, model, flags: reviewProfile(profile).length });
  }
  entries.sort((a, b) => b.savedAt - a.savedAt);
  return { entries, unreadable: entries.length !== all.length };
}

export async function loadAircraft(id: string) {
  const { record, bytes } = await transaction("readonly", (records, photos) => {
    const metadata = records.get(id);
    const photo = photos.get(id);
    return () => ({ record: read(metadata.result), bytes: photo.result });
  });
  if (!record) throw new Error("Profile unavailable");
  let image: Photo | null = null;
  if (record.hasPhoto && bytes instanceof ArrayBuffer) {
    const blob = new Blob([bytes], { type: "image/jpeg" });
    image = await readPanelPhoto(blob, true).catch(() => null);
  }
  return {
    profile: record.profile, image, imageError: record.hasPhoto && !image,
    stamp: { id: record.id, version: record.version },
  };
}

/** Refuse stale writes when the same aircraft changed in another tab. */
function modify(id: string, version: string | undefined, write: (records: IDBObjectStore, photos: IDBObjectStore) => void) {
  return transaction("readwrite", (records, photos) => {
    let matched = false;
    const check = records.get(id);
    check.onsuccess = () => {
      if (check.result?.version !== version) return;
      matched = true;
      write(records, photos);
    };
    return () => { if (!matched) throw new ProfileChanged(); };
  });
}

export async function saveAircraft(draft: Profile, image: Photo | null, stamp: Stamp | null) {
  const profile = parseProfile(draft);
  if (!profile) throw new Error("Invalid profile");
  const id = stamp?.id ?? newId();
  const version = newId();
  const record: Stored = {
    id, version, profile, hasPhoto: !!image, savedAt: Date.now(),
    uniqueName: profile.aircraft.identifier.normalize("NFKC").trim().toUpperCase(),
  };
  const bytes = await image?.blob.arrayBuffer();
  await modify(id, stamp?.version, (records, photos) => {
    records.put(record);
    if (bytes) photos.put(bytes, id);
    else photos.delete(id);
  });
  return { id, version };
}

export function removeAircraft({ id, version }: Stamp) {
  return modify(id, version, (records, photos) => {
    records.delete(id);
    photos.delete(id);
  });
}

export function clearAircraft() {
  return transaction("readwrite", (records, photos) => {
    records.clear();
    photos.clear();
    return () => undefined;
  });
}

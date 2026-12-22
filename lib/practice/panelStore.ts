import { validMarkers, type Marker } from "./panel";
import { readPanelPhoto, type Photo } from "./panelPhoto";

export interface Panel {
  name: string;
  photo: Photo;
  markers: Marker[];
}

const STORE = "panels";
const DATABASE = "sector-panel-practice";

/** Resolve only once IndexedDB commits the write, including quota checks. */
function run<T>(mode: IDBTransactionMode, request: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open(DATABASE, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const transaction = db.transaction(STORE, mode);
        const operation = request(transaction.objectStore(STORE));
        transaction.oncomplete = () => resolve(operation.result);
        transaction.onabort = () => reject(transaction.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

export async function listPanels() {
  if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === DATABASE)) return [];
  const names = await run("readonly", store => store.getAllKeys());
  return names.filter((name): name is string => typeof name === "string");
}

export async function loadPanel(name: string): Promise<Panel> {
  const record = await run("readonly", store => store.get(name));
  // Keep reading the original Blob records without migrating or rewriting
  // any saved photo until the user explicitly saves changes.
  const blob = record?.bytes instanceof ArrayBuffer
    ? new Blob([record.bytes], { type: "image/jpeg" }) : record?.blob;
  if (!(blob instanceof Blob) || blob.type !== "image/jpeg" || !validMarkers(record.markers)) {
    throw new Error("This saved panel is unavailable.");
  }
  return { name, photo: await readPanelPhoto(blob, true), markers: record.markers };
}

export async function savePanel(panel: Panel, overwrite: boolean) {
  // Private WebKit contexts can reject Blob values in IndexedDB. The same
  // normalized JPEG bytes are portable as a structured-clone ArrayBuffer.
  const record = { bytes: await panel.photo.blob.arrayBuffer(), markers: panel.markers };
  return run("readwrite", store => overwrite ? store.put(record, panel.name) : store.add(record, panel.name));
}

export function removePanel(name: string) {
  return run("readwrite", store => store.delete(name));
}

export function clearPanels() {
  return run("readwrite", store => store.clear());
}

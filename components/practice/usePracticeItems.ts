import { useEffect, useState } from "react";

type Reader<T> = (raw: string | null) => T[] | null;

function read<T>(key: string, parse: Reader<T>) {
  try {
    return parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

// Keep the journal and session archive independent. Only explicit UI actions
// write, and failed changes never replace the last known-good entries.
export function usePracticeItems<T extends { id: string }>(key: string, parse: Reader<T>) {
  const [entries, setEntries] = useState<T[] | null>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    function refresh() {
      setEntries(read(key, parse));
      setFailed(false);
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === key) refresh();
    }
    refresh();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [key, parse]);

  function update(change: (current: T[]) => T[]) {
    // Include edits already saved in other tabs, even before the storage event.
    const current = read(key, parse);
    if (!current) {
      setEntries(null);
      return false;
    }
    const next = change(current);
    try {
      if (next.length) localStorage.setItem(key, JSON.stringify(next));
      else localStorage.removeItem(key);
    } catch {
      setFailed(true);
      return false;
    }
    setEntries(next);
    setFailed(false);
    return true;
  }

  return {
    entries: entries ?? [],
    unreadable: !entries,
    failed,
    update,
    remove: (id: string) => update((current) => current.filter((item) => item.id !== id)),
  };
}

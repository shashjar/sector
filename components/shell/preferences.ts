import { createContext, useContext, useState, useSyncExternalStore } from "react";

const defaults = { fahrenheit: false, hpa: false, largeText: false, student: false, listenFirst: false };
type Preferences = typeof defaults;
export const PreferencesContext = createContext(defaults);
export const usePreferences = () => useContext(PreferencesContext);

const key = "sector.display";
function read(): Preferences {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "{}");
    return {
      fahrenheit: data?.fahrenheit === true,
      hpa: data?.hpa === true,
      largeText: data?.largeText === true,
      student: data?.student === true,
      listenFirst: data?.listenFirst === true,
    };
  } catch {
    return defaults;
  }
}

const subscribe = () => () => {};
export function useDisplaySettings() {
  // Hydrate server HTML with its defaults, then apply this browser's choices.
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  const [value, setValue] = useState(read);
  return {
    value: hydrated ? value : defaults,
    update(change: Partial<Preferences>) {
      const next = { ...value, ...change };
      setValue(next);
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Private browsing can restrict storage. Keep the change in memory.
      }
    },
  };
}

import { useEffect, useState } from "react";

import { loadRunways, type RunwayData } from "@/lib/runwayIndex";

export function useRunways() {
  const [data, setData] = useState<RunwayData | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (failed) return;
    let current = true;
    void loadRunways().then(
      (value) => { if (current) setData(value); },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [failed]);
  return { data, failed, retry: () => setFailed(false) };
}

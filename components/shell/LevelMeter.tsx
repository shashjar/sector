import { useEffect, useState } from "react";

/** Only the meter subscribes to these 25 Hz level updates. */
export function LevelMeter({ node }: { node: AudioWorkletNode }) {
  const [meter, setMeter] = useState({ percent: 0, receiving: false });

  useEffect(() => {
    function receive({ data }: MessageEvent) {
      if (data.type !== "level") return;
      const percent = Math.max(0, Math.min(100, Math.round(data.value * 1200)));
      const receiving = Boolean(data.open);
      setMeter((last) => last.percent === percent && last.receiving === receiving ? last : { percent, receiving });
    }
    node.port.addEventListener("message", receive);
    node.port.start();
    return () => node.port.removeEventListener("message", receive);
  }, [node]);

  return (
    <span className="flex h-3 w-5 overflow-hidden rounded-sm bg-surface-2 @min-[335px]:w-9" title={meter.receiving ? "Receiving" : "Quiet"}>
      <span className={`h-full transition-[width] duration-100 ${meter.receiving ? "bg-accent" : "bg-border-strong"}`}
        style={{ width: `${meter.percent}%` }} />
    </span>
  );
}

import type { AirportGuides } from "@/components/scope/useAirportGuides";
import type { LonLat } from "@/lib/airspace";
import { RING_RADII } from "@/lib/mapGuides";

export function DistanceRings({ airport, position, guides, onClose }: {
  airport: string;
  position: LonLat;
  guides: AirportGuides;
  onClose: () => void;
}) {
  const active = guides.rings?.airport === airport ? guides.rings.radii : null;
  return (
    <details className="border-t border-border px-3 text-xs">
      <summary className="cursor-pointer py-3">Distance rings</summary>
      <p className="mb-2 text-text-dim">Nautical miles from the {airport} airport reference point. For study only.</p>
      <div className="mb-3 grid grid-cols-3 gap-1">
        {RING_RADII.map((radii) => (
          <button
            key={radii.join("-")}
            type="button"
            aria-label={`${active === radii ? "Hide" : "Show"} ${radii.join(", ")} NM rings`}
            aria-pressed={active === radii}
            className="tnum h-9 rounded border border-border-strong text-text hover:bg-surface-2 aria-pressed:border-accent aria-pressed:text-accent-bright"
            onClick={() => {
              if (active === radii) guides.hideRings();
              else guides.showRings({ airport, origin: position, radii });
              onClose();
            }}
          >
            {radii.join(" · ")}
          </button>
        ))}
      </div>
    </details>
  );
}

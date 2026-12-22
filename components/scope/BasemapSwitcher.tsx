"use client";

import { BASEMAP_ORDER, BASEMAPS, type BasemapId } from "@/lib/basemaps";

interface BasemapSwitcherProps {
  value: BasemapId;
  onChange: (id: BasemapId) => void;
}

/**
 * Segmented control over the ground layers.
 */
export function BasemapSwitcher({ value, onChange }: BasemapSwitcherProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Basemap"
      className="pointer-events-auto flex max-w-full overflow-hidden rounded border border-border-strong bg-surface/95 backdrop-blur-sm"
    >
      {BASEMAP_ORDER.map((id, index) => {
        const basemap = BASEMAPS[id];
        const selected = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={selected}
            title={basemap.hint}
            onClick={() => onChange(id)}
            className={[
              "min-w-0 px-1.5 py-2 font-mono text-[0.61rem] @min-[370px]:px-2 @min-[400px]:px-2.5 @min-[400px]:text-[0.68rem] @min-[400px]:tracking-[0.06em] uppercase transition-colors",
              index > 0 ? "border-l border-border" : "",
              selected
                ? "bg-accent-wash text-accent"
                : "text-text-dim hover:bg-surface-2 hover:text-text",
            ].join(" ")}
          >
            {basemap.label}
          </button>
        );
      })}
    </div>
  );
}

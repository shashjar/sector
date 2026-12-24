import { createContext } from "react";
import type { Box3 } from "three";
import type { Point } from "@/lib/practice/flight/fixtures/localLesson";
import type { Cue } from "./describe";
import type { Faces } from "./faces";
import type { Ground, Strip } from "./ground";
import type { Board } from "./signs";

// Optional, immutable and scoped to the lesson. Exterior geometry, the
// step-only scan and the seated description must share one field layout.
export type Region = Readonly<{
  paint: (ground: Ground, objects: Faces) => void;
  strips: readonly Strip[];
  signs: readonly Board[];
  socks: readonly Point[];
  cues: readonly Cue[];
  walls: readonly Box3[];
}>;

export const AdditionalRegion = createContext<Region | undefined>(undefined);

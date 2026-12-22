import { createContext } from "react";
import { primary } from "@/lib/nasr";

// A listening session keeps one coherent set of map and frequency sources.
// A reload after a cycle boundary picks up the next release.
export const NasrContext = createContext(primary);

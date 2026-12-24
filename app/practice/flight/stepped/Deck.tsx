import { lazy, type ComponentProps } from "react";
import type { ReachDeck } from "../reach/ReachDeck";
import type { Binding } from "../cockpit/Handling";

const Seated = lazy(() => import("../reach/ReachDeck").then(m => ({ default: m.ReachDeck })));
const Stepped = lazy(() => import("./Station"));

export type DeckProps = ComponentProps<typeof ReachDeck> & {
  controlsBinding: Binding;
  holdTicks?: number;
  assistance?: "turn" | "level" | "leg" | "heading";
};

// Only the pilot's view changes. The stack editor, kneeboard, incoming
// transmissions and physical control strip retain their original owners.
export function Deck(props: DeckProps) {
  return props.holdTicks === undefined ? <Seated {...props} /> : <Stepped {...props} holdTicks={props.holdTicks} />;
}

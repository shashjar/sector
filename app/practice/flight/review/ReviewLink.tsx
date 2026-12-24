import { lazy, Suspense, useState } from "react";
import type { ContactSeat } from "@/lib/practice/flight/firstContact";
import type { Stopped } from "@/lib/practice/flight/review/contact";
import type { groundReview } from "@/lib/practice/flight/review/ground";
import { key } from "../../avionics/styles";
import { Slot } from "../FlightRoom";

export type Source =
  | { from: "contact"; attempt: Stopped<ContactSeat> }
  | { from: "ground"; attempt: Parameters<typeof groundReview>[0] };

const StoppedAttempt = lazy(() => import("./StoppedAttempt"));

// Mounted only on a stopped attempt. Keep the wider controller, commands,
// old branches and abort handles outside the detached review.
export function ReviewLink(source: Source) {
  const [open, show] = useState(false);
  return <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
    <button className={key} aria-haspopup="dialog" onClick={() => show(true)}>Review one decision</button>
    <span className="flex-1 basis-48 text-sm text-text-dim">Choose a moment from this attempt and explain what you expected.</span>
    {open && <Slot name="Decision review">
      <Suspense fallback={<p role="status" className="text-sm">Preparing review…</p>}>
        <StoppedAttempt {...source} dismiss={() => show(false)} />
      </Suspense>
    </Slot>}
  </div>;
}

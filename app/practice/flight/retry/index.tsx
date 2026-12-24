import { useId } from "react";
import { stampTime } from "@/lib/practice/flight/review";
import type { RetryOffer, RetryPoint } from "@/lib/practice/flight/retry";
import { heading, help, key, label } from "../../avionics/styles";

function pointTime(point: RetryPoint) {
  return stampTime(point.tick).split(".")[0].padStart(5, "0");
}

// This is a stopped-review control, separate from the read-only comparison.
// Its label and orientation contain pilot-facing information only.
export function DecisionRetry({ offer, onRetry }: {
  offer: RetryOffer | null;
  onRetry: (choice: RetryOffer) => void;
}) {
  const description = useId();
  if (!offer) return null;
  const { point, remaining, unavailable } = offer;
  return <section aria-label="Decision retry" className="flex min-w-0 flex-wrap items-center gap-3 border-y border-border py-3">
    <div className="min-w-0 flex-1 basis-48" id={description}>
      <p className={label}>Attempt {point.attemptNumber} · {pointTime(point)}</p>
      <h2 className={heading}>{point.label}</h2>
      <p className="text-sm text-text-dim">{point.context}</p>
      <p className={help + " mt-1"}>{unavailable ??
        `Starts paused. Keeps past attempts. ${remaining}\u00a0${remaining === 1 ? "retry" : "retries"}\u00a0left.`}</p>
    </div>
    {!unavailable && <button type="button" className={key + " w-full sm:w-auto"} aria-describedby={description}
      onClick={() => onRetry(offer)}>
      <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor"
        strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 3 2.5 7.5 7 12M3 7.5h9a4.5 4.5 0 0 1 0 9H9" />
      </svg>
      Retry this decision
    </button>}
  </section>;
}

export function RetryOrientation({ point }: { point: RetryPoint }) {
  return <div role="status" className="min-w-0 border-l border-border-strong pl-3 text-sm">
    <p className="font-medium text-[#a8f4fb]">{point.label} · {pointTime(point)}</p>
    <p>{point.context}</p>
    <p className="text-text-dim">Paused here. Earlier actions come from attempt {point.attemptNumber}.</p>
  </div>;
}

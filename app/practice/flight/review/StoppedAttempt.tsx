import { useState } from "react";
import { retryTraces } from "@/lib/practice/flight/retry";
import { groundWords } from "@/lib/practice/flight/ground";
import { contactReview } from "@/lib/practice/flight/review/contact";
import { groundReview } from "@/lib/practice/flight/review/ground";
import { DecisionReview } from "./DecisionReview";
import type { Source } from "./ReviewLink";

export default function StoppedAttempt(source: Source & { dismiss: () => void }) {
  const [traces] = useState(() => {
    if (source.from === "retries") return retryTraces(source.attempt, source.previous);
    return [source.from === "contact" ? contactReview(source.attempt) : groundReview(source.attempt, groundWords)];
  });
  return <DecisionReview traces={traces} modal dismiss={source.dismiss} />;
}

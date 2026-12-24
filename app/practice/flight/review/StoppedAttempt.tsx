import { useState } from "react";
import { groundWords } from "@/lib/practice/flight/ground";
import { contactReview } from "@/lib/practice/flight/review/contact";
import { groundReview } from "@/lib/practice/flight/review/ground";
import { DecisionReview } from "./DecisionReview";
import type { Source } from "./ReviewLink";

export default function StoppedAttempt(source: Source & { dismiss: () => void }) {
  const [trace] = useState(() => source.from === "contact" ? contactReview(source.attempt) : groundReview(source.attempt, groundWords));
  return <DecisionReview traces={[trace]} modal dismiss={source.dismiss} />;
}

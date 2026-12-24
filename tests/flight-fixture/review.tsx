import { createRoot } from "react-dom/client";
import { DecisionReview } from "@/app/practice/flight/review/DecisionReview";
import { reviewExamples } from "@/lib/practice/flight/review/examples";

const root = createRoot(document.getElementById("fixture")!);
function dismiss() {
  root.render(<main className="p-4 text-text">
    <p className="text-sm text-accent-bright">Simulation · Fictional field</p>
    <h1 role="status" className="text-xl">Review cleared</h1>
    <p>Reflections discarded. Nothing was sent or saved.</p>
  </main>);
}
root.render(<DecisionReview examples traces={reviewExamples()} dismiss={dismiss} />);

import { createRoot } from "react-dom/client";
import { GroundRoute } from "@/app/practice/flight/ground-route/GroundRoute";

createRoot(document.getElementById("fixture")!).render(<>
  {/* The private mount injects JS and built Practice styles only. Match
      the original diagram's CSS module for both dashed review strokes. */}
  <style>{"#fixture polyline[stroke-width='7'],#fixture polyline[stroke-width='4']{stroke-dasharray:10 7}"}</style>
  <GroundRoute />
</>);

import { createRoot } from "react-dom/client";
import Cockpit from "@/app/practice/flight/interior/Cockpit";
import { RunupBench } from "@/app/practice/flight/runup/Runup";

createRoot(document.getElementById("fixture")!).render(<RunupBench cockpit={seat => <Cockpit seat={seat} />} />);

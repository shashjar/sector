import { createRoot } from "react-dom/client";
import { FlightRoom } from "@/app/practice/flight/FlightRoom";
import { stackLesson } from "@/app/practice/flight/stack/lesson";

createRoot(document.getElementById("fixture")!).render(<FlightRoom lesson={stackLesson} />);

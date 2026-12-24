import { createRoot } from "react-dom/client";
import { FlightRoom } from "@/app/practice/flight/FlightRoom";
import { airworkLesson } from "@/app/practice/flight/airwork/lesson";

createRoot(document.getElementById("fixture")!).render(<FlightRoom lesson={airworkLesson} />);

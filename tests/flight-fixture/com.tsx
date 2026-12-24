import { useReducer, useState } from "react";
import { createRoot } from "react-dom/client";
import { Com } from "@/app/practice/flight/Com";
import { callHandoff, changeCom, hearHandoff, routeCom, startCom, type ComRoute, type Handoff } from "@/lib/practice/flight/com";

// Drive controller timing explicitly, so tests can retune mid-call.
const ground = { station: "Alder Bend Ground", channelKHz: 121700, text: "Skyhawk 734KT, contact Tower 119.85." };

function Bench({ preset }: { preset: "ready" | "cruise" }) {
  const [state, dispatch] = useReducer(changeCom, preset, startCom);
  const [sent, setSent] = useState<ComRoute | null>(null);
  const [handoff, setHandoff] = useState<Handoff | null>(null);
  const [message, setMessage] = useState("");
  return (
    <>
      <Com state={state} dispatch={dispatch} />
      <div className="flex flex-wrap gap-4">
        <button onClick={() => dispatch({ kind: "power", powered: !state.powered })}>Toggle power</button>
        <button onClick={() => {
          if (sent) {
            const heard = hearHandoff(state, sent, ground);
            setHandoff(heard);
            setMessage(heard ? ground.text : "Missed call");
            setSent(null);
          } else {
            setMessage("");
            setHandoff(null);
            setSent(routeCom(state));
          }
        }}>{sent ? "Finish Ground call" : "Begin Ground call"}</button>
      </div>
      <output aria-label="Exchange">{message}</output>
      {handoff && (
        <form autoComplete="off" onSubmit={event => {
          event.preventDefault();
          const field = event.currentTarget.querySelector("input")!;
          const next = callHandoff(state, handoff, field.value);
          setMessage(next === handoff ? "No response" : next.phase);
          setHandoff(next);
          field.value = "";
        }}>
          <input aria-label="Pilot call" className="border" /><button>Send</button>
        </form>
      )}
    </>
  );
}

function Fixture() {
  const [preset, setPreset] = useState<"ready" | "cruise">("ready");
  return (
    <main className="mx-auto grid h-dvh max-w-2xl gap-3 overflow-y-auto" style={{ alignContent: "start", padding: 12 }}>
      <Bench key={preset} preset={preset} />
      <button onClick={() => setPreset("cruise")}>Cruise setup</button>
    </main>
  );
}

createRoot(document.getElementById("fixture")!).render(<Fixture />);

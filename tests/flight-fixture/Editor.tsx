import { useRef, useState } from "react";
import type { FlightControls } from "@/app/practice/flight/FlightRoom";

export default function Editor({ seat, tick, editing, edit, cancel, resume, send }: FlightControls<string, string>) {
  const [draft, setDraft] = useState("");
  const first = useRef(send);
  return (
    <div>
      <p>Tick {tick}</p>
      <p>Received {seat || "nothing"}</p>
      <button onClick={edit}>Type call</button>
      <button onClick={() => { if (first.current("stale")) throw new Error("Stale callback accepted"); }}>Old callback</button>
      {editing && <>
        <input aria-label="Draft" autoComplete="off" value={draft} onChange={e => setDraft(e.target.value)} />
        <button onClick={() => {
          // A duplicate invocation from the same input event cannot send twice.
          if (!send(draft) || send(draft)) throw new Error("Unexpected submission count");
        }}>Send and resume</button>
        <button onClick={() => { setDraft(""); resume(); }}>Discard and resume</button>
        <button onClick={cancel}>Cancel edit</button>
      </>}
    </div>
  );
}

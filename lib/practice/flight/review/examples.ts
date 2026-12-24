// Private fixture setup only. Run before mounting the review, never in a
// render, scrub or retry handler. The component receives only detached data.
import { scheduleAirtime, startAirtime, stepAirtime } from "../airtime";
import { clearances, deliver, issue } from "../clearances";
import { startCom } from "../com";
import { startContact } from "../firstContact";
import { groundWords } from "../ground";
import { assessTaxi } from "../ground-route";
import { reference } from "../ground-route/brief";
import { startDrill, changeDrill } from "../ground-route/drill";
import { compareReadback } from "../readback";
import { frame, resume, submit } from "../session";
import { stepSurface } from "../surface";
import { contactReview } from "./contact";
import { received } from "./ground";
import { detach, type Cue, type Finding, type Position } from ".";

export function firstCall(interrupted = false) {
  let s = resume(startContact("West ramp"), 0);
  const calls = [
    "Alder Bend Ground, Skyhawk 734KT, request taxi.",
    "West ramp, Skyhawk 734KT.",
    "Runway 27 via Alpha, cross 18 on Alpha, Bravo, Skyhawk 734KT.",
    "Hold short of Runway 27, Skyhawk 734KT.",
  ];
  for (const [turn, text] of calls.entries()) {
    const accepted = submit(s, s.ticket, { kind: "call", turn, text });
    if (!accepted.session) throw new Error("Unable to seed the West ramp example.");
    s = frame(accepted.session, s.anchor / 1000 + 50);
    if (turn === 2 && interrupted) break;
    while (s.world?.seat.pending && s.tick < 80) s = frame(s, s.anchor / 1000 + 50);
  }
  return { seat: s.world!.seat, tick: s.tick, history: s.history, truncated: s.truncated, attemptNumber: s.branch + 1 };
}

function afterCrossing() {
  let drill = changeDrill(startDrill("normal"), { brief: reference("G1") });
  for (let i = 0; i < 3; ++i) drill = changeDrill(drill, "ahead");
  return drill;
}

const amendment = clearances.charlieStop;
const words = groundWords.charlieStop;
const reply = "Via Alpha, Charlie, hold short of 27 at Charlie, N734KT.";

// The same measured Alder Bend turn, two scripted choices. Deliberately
// withhold both appearances of the taxiway in B. No presumed recognition.
export function forkExample(interrupted: boolean) {
  const start = afterCrossing();
  let track = start.track;
  const first = track.tick, send = first + 1, heard = first + 128;
  const choice = interrupted ? heard + 1 : first + 625;
  const { channelKHz } = amendment;
  const com = startCom();
  let air = scheduleAirtime(startAirtime(first),
    { id: 1, tick: send, text: words, channelKHz, source: "ground" }, com, { duration: 128 });
  let ledger = issue(start.ledger, amendment, track.aircraft);
  const cues: Cue[] = [
    { tick: first, kind: "indication", text: "On Alpha after crossing 18. Groundspeed 4 m/s. Heading 090° true." },
    { tick: first, kind: "help", text: "Speed held by the simulated crew. Pilot chooses direction and braking." },
  ];
  const findings: Finding[] = [
    { tick: first, kind: "instruction", revision: "G1", text: groundWords.G1 },
    { tick: send, kind: "instruction", revision: "Charlie amendment", text: words },
  ];
  const path: Position[] = [];
  function mark() {
    const { eastM, northM, speedMps } = track.aircraft;
    path.push({ tick: track.tick, eastM, northM, speedMps });
  }
  mark();
  for (let tick = send; tick < first + 1200; ++tick) {
    if (tick <= heard) {
      // 16 words, eight ticks each. Zero-based words 8 and 15 name Charlie.
      const word = Math.floor((tick - send) / 8);
      const result = stepAirtime(air, tick, com, () => !interrupted || (word !== 8 && word !== 15));
      air = result.air;
      if (tick === heard) {
        const caption = result.captions[0];
        ledger = deliver(ledger, amendment, result.deliveries[0].receipt.status);
        cues.push(received(caption));
        if (interrupted) cues.push({ tick, kind: "gap", text: "Two gaps in reception. Missing words unavailable." });
      }
    }
    if (tick === heard + 1) {
      if (interrupted) {
        cues.push({ tick, kind: "note", text: "I thought I heard Bravo. I need to check." });
        findings.push({ tick, kind: "comparison", text: "The note says Bravo. The receiver missed both mentions of Charlie. No readback was recorded." });
      } else {
        const result = compareReadback(ledger, { ...amendment, transmission: 1, text: reply });
        if (result.outcome !== "matched") throw new Error("Unsupported fork readback.");
        ledger = result.ledger;
        cues.push({ tick, kind: "words", text: reply, channelKHz });
        findings.push({ tick, kind: "comparison", text: "The readback matched the amended route and hold." });
      }
    }
    if (tick === choice) cues.push({ tick, kind: "action", text: interrupted
      ? "Power at idle. Both brakes applied." : "Continue straight. Steering centered." });
    const brake = interrupted && tick >= choice;
    const step = stepSurface(track.aircraft, { drive: brake ? 0 : .1, brake: brake ? 1 : 0, rudder: 0 });
    if (!step.ok) throw new Error("Unsupported surface sample.");
    const measured = assessTaxi(track, ledger, tick, [step.sweep]);
    ({ track, ledger } = measured);
    if (tick === heard || tick === choice || measured.events.length) mark();
    if (measured.suspend || track.aircraft.speedMps === 0) break;
  }
  const { tick, aircraft } = track;
  const stopped = aircraft.speedMps === 0;
  if (interrupted !== stopped || (!stopped && track.leg !== "a2")) throw new Error("Unexpected endpoint.");
  const afterCall = (aircraft.eastM - path[1].eastM).toFixed(1);
  cues.push({ tick, kind: "indication", text: `Groundspeed ${aircraft.speedMps} m/s. End of excerpt.` });
  findings.push({ tick, kind: "outcome", text: stopped
    ? `After ${afterCall} m of braking the aircraft stopped on Alpha, clear of both runways and before the turn. The instruction was still unresolved.`
    : `At ${aircraft.eastM.toFixed(1)} m east the full aircraft passed the Charlie branch while still on Alpha. The simulation paused at 4 m/s.` });
  return detach({
    scenario: "alder-bend-1", run: stopped ? "Alpha B" : "Alpha A", attempt: 1, end: tick,
    focus: choice, title: stopped ? "Alpha B" : "Alpha A", omitted: 0, omittedMovement: 0,
    assistance: "Simulated crew held 4 m/s until any brake input. The pilot chose the action.",
    scope: "Modeled excerpt on Alpha · Ground 121.700 MHz. Earlier taxi not shown. The radio uses timed captions.",
    source: "Alder Bend · Charlie amendment, revision 1. Trainer A ground model and full footprint sampled every 50 ms.",
    question: "How would I check a changed taxiway while keeping the next turn in view?",
    pair: stopped
      ? "In Alpha A the pilot read Charlie back correctly, then missed the turn."
      : "In Alpha B the pilot wrote Bravo, then stopped clear of the turn.",
    cues, findings, path,
  });
}

export function reviewExamples() {
  return [contactReview(firstCall()), forkExample(false), forkExample(true), contactReview(firstCall(true))];
}

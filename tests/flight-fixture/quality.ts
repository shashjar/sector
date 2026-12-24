// Page-local lab. Hold the same view, move only the compositor timestamp
// returned at a successful fence. Neither the aircraft nor the camera moves.
import { mountSeat } from "@/app/practice/flight/outside/renderer";
import { installCabin, type DeckFrame } from "@/app/practice/flight/interior/assembly";
import { forward } from "@/lib/practice/flight/projection";
import { detailText, inspection, parts } from "@/lib/practice/flight/interior/inspection";
import { sample } from "./interior/bench";

const canvas = document.createElement("canvas");
canvas.style.cssText = "width:880px;height:500px";
const cue = document.createElement("p");
document.getElementById("fixture")!.append(canvas, cue);
const gl = canvas.getContext("webgl2", { antialias: false, alpha: false })!;
let stamp = 0, cost = 0, resolved = false, decorated = false;
Object.defineProperty(document.timeline, "currentTime", { get: () => stamp });
const check = gl.clientWaitSync.bind(gl);
gl.clientWaitSync = (...args) => {
  const result = check(...args);
  if (result === gl.ALREADY_SIGNALED || result === gl.CONDITION_SATISFIED) stamp += cost;
  return result;
};
const locate = gl.getUniformLocation.bind(gl), set = gl.uniform1i.bind(gl);
const detail = new WeakSet<WebGLUniformLocation>();
gl.getUniformLocation = (program, name) => {
  const id = locate(program, name);
  if (id && name === "decoration") detail.add(id);
  return id;
};
gl.uniform1i = (id, value) => {
  if (id && detail.has(id)) decorated = value === 1;
  set(id, value);
};
const blit = gl.blitFramebuffer.bind(gl);
gl.blitFramebuffer = (...args) => {
  resolved = true;
  blit(...args);
};

const radio = parts.find(part => part.id === "com1")!;
const seat = sample("Ready");
const mount = mountSeat<DeckFrame>(canvas, (reading, frame) => {
  if (!reading.visible) throw new Error(reading.issue);
  cue.textContent = frame.focalPx ? detailText(radio, frame) : reading.text;
  cue.dataset.finish = decorated ? "full" : resolved ? "plain" : "economy";
}, installCabin);
for (const label of ["Sign", "Radio"]) {
  const button = document.createElement("button");
  button.textContent = label;
  button.onclick = () => {
    const finish = cue.dataset.finish;
    if (finish === "economy") stamp += 3000;
    cost = finish === "full" ? 125 : 50;
    resolved = false;
    cue.dataset.finish = "";
    mount.show({
      ...seat,
      pose: { ...seat.pose, positionM: [-95, -260, 0] },
      ...(label === "Radio" ? inspection(radio, forward.eyeM) :
        { look: { ...forward, yawDeg: -21, downDeg: 1 }, magnification: 2.5 }),
    });
  };
  cue.parentElement!.append(button);
}
window.addEventListener("pagehide", () => mount.dispose(), { once: true });

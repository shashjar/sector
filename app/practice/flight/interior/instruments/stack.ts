import { Group, Mesh, PlaneGeometry } from "three";
import { panelY, readInstrument, type PanelReading, type StackId } from "@/lib/practice/flight/interior/panel";
import { audioPanel, comPanel, comRows, navigatorKeys, navigatorPanel, transponderPanel } from "./displays";
import { print, rad } from "./hardware";
import { chassis, dial, key } from "./radioHardware";
import { isControl, isKey, type StackPaint } from "@/lib/practice/flight/stack";
import { stackControls } from "@/lib/practice/flight/indications";

const localHeight = (u: number, center: number) => (panelY(u) - panelY(center)) * 1000;
function encoder(group: Group, id: string, y: number) {
  dial(group, id + "-outer", 52, y, "outer");
  dial(group, id + "-inner", 52, y, "inner");
}

export function createUnit(id: StackId, center: number, height: number) {
  const group = new Group();
  group.add(chassis(height));
  const { ctx, material, texture } = print(160, height, 1024);
  const screen = new Mesh(new PlaneGeometry(160, height), material);
  screen.position.z = 0.51;
  group.add(screen);

  // Keep all touch surfaces distinct, including the two concentric knobs.
  // Only a committed observation turns a selector or changes the glass.
  const render = (() => {
    switch (id) {
      case "audio": {
        dial(group, "mic", -59, 0, "single");
        dial(group, "volume", 52, 0, "single");
        key(group, "monitor1", -25, 0, "1");
        key(group, "monitor2", 2, 0, "2");
        return (p: PanelReading) => audioPanel(ctx, p);
      }
      case "com1": case "com2": {
        for (const row of comRows(id === "com1")) {
          encoder(group, row.id, row.y);
          key(group, row.id + "-transfer", 17, row.y, "transfer");
        }
        return (p: PanelReading) => comPanel(ctx, p, id === "com1");
      }
      case "navigator": {
        encoder(group, "navigator", localHeight(1.183, center));
        navigatorKeys.forEach((name, i) => {
          key(group, "navigator-" + name.toLowerCase(), -60 + 24 * i, localHeight(1.133, center), name);
        });
        return (p: PanelReading, stack?: StackPaint) => navigatorPanel(ctx, p, stack?.selector);
      }
      case "transponder": {
        const row = localHeight(1.084, center);
        dial(group, "mode", 55, row, "single");
        key(group, "clear", 0, row, "CLR");
        key(group, "cancel", 23, row, "CXL");
        for (let i = 0; i <= 7; ++i) key(group, "digit-" + i, -66 + 19 * i, localHeight(1.053, center), String(i));
        return (p: PanelReading) => transponderPanel(ctx, p);
      }
    }
  })();
  let previous = "";
  return {
    group,
    update(p: PanelReading, stack?: StackPaint) {
      // A spring can move on dark glass. Hardware updates must precede
      // the cached texture check and never require a frequency change.
      for (const node of group.children) {
        const control: unknown = node.userData.controlId;
        if (!isControl(control)) continue;
        if (isKey(control)) {
          node.position.z = stack?.pressed === control ? -1000 * stackControls[control].travelM : 0;
        } else {
          const degrees = stack?.positions[control] ?? (control === "mic" ? (p.com.audio.mic === 1 ? -22.5 : 22.5)
            : control === "volume" ? 2.7 * p.com.audio.volume - 135
            : control === "mode" ? { STBY: -45, ON: 0, ALT: 45 }[p.xpdr.mode] : 0);
          node.rotation.z = -degrees * rad;
        }
      }
      const state = [readInstrument(id, p)];
      if (id === "com1" || id === "com2") state.push(readInstrument("audio", p));
      if (id === "navigator") {
        const s = stack?.selector;
        // readInstrument includes rounded range, bearing and the CDI flag.
        // Movement of the physical needle alone never repaints this glass.
        if (s && p.com.powered) state.push(s.fix + "/" + s.before + "/" + s.leg);
      }
      const key = state.join("/");
      if (key === previous) return;
      previous = key;
      ctx.fillStyle = "#24272a";
      ctx.fillRect(-80, -height / 2, 160, height);
      for (const node of group.children) {
        if (!node.userData.controlId) continue;
        const { x, y } = node.position;
        if (node.userData.key) {
          ctx.fillStyle = "#0a0d0e";
          ctx.fillRect(x - 8, -y - 8, 16, 16);
        }
      }
      render(p, stack);
      texture.needsUpdate = true;
    },
  };
}

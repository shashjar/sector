import { enterCode, modes, specialCode, type Mode, type Transponder as XPDR } from "@/lib/practice/avionics";
import { heading, help, key, label, screen, shell } from "./styles";

export function Transponder({ xpdr, change }: { xpdr: XPDR; change: (next: XPDR) => void }) {
  const { mode, code, pending } = xpdr;
  return (
    <section className={shell} aria-label="Transponder"
      onClick={event => {
        // WebKit can leave focus on the page after a pointer click. Keep
        // subsequent hardware-keypad input scoped to the selected instrument.
        if (event.target instanceof Element && !event.currentTarget.contains(document.activeElement)) {
          event.target.closest("button")?.focus({ preventScroll: true });
        }
      }}
      onKeyDown={event => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
        const digit = event.key === "Backspace" ? "clear" : event.key === "Escape" ? "cancel" : event.key;
        const next = enterCode(xpdr, digit);
        if (next === xpdr) return;
        event.preventDefault();
        change(next);
      }}>
      <div className="flex items-baseline justify-between gap-2">
        <h2 className={heading}>Transponder</h2>
        <span className={label}>XPDR</span>
      </div>
      <div className={screen + " mt-3 flex items-center justify-between gap-3"}>
        <div>
          <p className={label}>{pending ? "Entering" : "Code"}</p>
          <output aria-label="Transponder display" className="font-mono text-3xl tracking-[.16em] text-[#92e6eb]">
            {pending ? pending.padEnd(4, "–") : code}
          </output>
        </div>
        <div className="text-right">
          <p className="text-sm font-medium text-accent-bright">{mode}{pending && " · Current " + code}</p>
          <p className={help}>{modes[mode]}{mode === "ALT" && " · encoder assumed"}</p>
        </div>
      </div>
      {specialCode(code) && <p role="alert" className="mt-2 text-xs leading-relaxed text-accent-bright">Special code range. Simulation only. Review AIM 4-1-20 with your instructor.</p>}
      <div className="mt-2 grid grid-cols-3 gap-2">
        {(Object.keys(modes) as Mode[]).map(value => (
          <button key={value} className={key + " font-mono"} aria-pressed={mode === value}
            onClick={() => change({ ...xpdr, mode: value })}>{value}</button>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1 sm:grid-cols-8">
        {"01234567".split("").map(digit => (
          <button key={digit} className={key + " font-mono"} aria-label={"Code digit " + digit}
            onClick={() => change(enterCode(xpdr, digit))}>{digit}</button>
        ))}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <p className={help + " flex-1"}>Fourth digit sets the code.</p>
        <button className={key} disabled={!pending} aria-label="Clear last digit" onClick={() => change(enterCode(xpdr, "clear"))}>CLR</button>
        <button className={key} disabled={!pending} aria-label="Cancel code entry" onClick={() => change(enterCode(xpdr, "cancel"))}>Cancel</button>
      </div>
    </section>
  );
}

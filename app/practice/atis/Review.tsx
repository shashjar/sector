import { useEffect, useRef } from "react";
import { broadcast, checkCopy, fields, order, reports, type Notes } from "@/lib/practice/atis";
import type { Player } from "./Receiver";

const cell = "min-w-0 whitespace-pre-wrap wrap-anywhere";
const column = "grid grid-cols-1 gap-x-3 gap-y-2 @min-[16rem]:grid-cols-2 @min-[42rem]:grid-cols-[1fr_1fr_1.2fr]";

export function Review({ index, copy, call, player, next }: {
  index: number;
  copy: Notes;
  call: string;
  player: Player;
  next: (advance: boolean) => void;
}) {
  const report = reports[index];
  const script = broadcast(report);
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    title.current?.scrollIntoView({ block: "start" });
  }, []);

  return (
    <section aria-label="Compare notes" className="mx-auto max-w-3xl">
      <h2 ref={title} tabIndex={-1} className="scroll-mt-4 text-xl font-medium text-[#edf3f8] focus:outline-none">
        Information {report.code}
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-text-dim">
        Only the code, time and altimeter get a text check. Compare the rest yourself. Tap a field to hear it again.
      </p>
      {player.error && <p role="status" className="mt-2 text-sm text-accent-bright">{player.error}</p>}
      <div className="mt-4 rounded-xl border border-border-strong bg-surface px-3 sm:px-5">
        <div className={column + " label py-4 @max-[16rem]:hidden"} aria-hidden="true">
          <span className="hidden @min-[42rem]:inline">Replay</span><span>Your copy</span><span>Broadcast</span>
        </div>
        {order.map((key, i) => {
          const value = copy[key] ?? "";
          const status = checkCopy(key, value, report);
          const playing = player.line === i;
          return (
            <div role="group" aria-label={fields[key]} className={column + " items-center border-t border-border py-2 text-sm"} key={key}>
              <button onClick={() => playing ? player.stop() : player.play(i, true)}
                aria-label={(playing ? "Stop " : "Replay ") + fields[key]}
                className="col-span-full flex min-h-11 cursor-pointer items-center gap-2 text-left text-text-dim hover:text-accent-bright @min-[42rem]:col-span-1">
                <span aria-hidden="true" className="text-xs text-accent-bright">{playing ? "■" : "▶"}</span>{fields[key]}
              </button>
              <div className={cell}>
                <span className="block text-xs text-text-dim @min-[16rem]:sr-only">Your copy </span>{value.trim() || "—"}
                <span className={"block text-xs " + (status.startsWith("Check") ? "text-accent-bright" : "text-text-dim")}>{status}</span>
              </div>
              <p className={cell}><span className="block text-xs text-text-dim @min-[16rem]:sr-only">Broadcast </span>{script.reference[key]}</p>
            </div>
          );
        })}
      </div>
      <h3 className="mt-6 text-lg font-medium text-[#edf3f8]">Your first call</h3>
      <p className={cell + " mt-2 text-sm"}>{call.trim() || "Spoken aloud · No recording"}</p>
      <h3 className="label mt-5">One way to say it</h3>
      <p className="mt-2 border-l-2 border-accent pl-3 leading-relaxed">{script.call}</p>
      <p className="mt-3 text-sm leading-relaxed text-text-dim">
        Compare who you called, your full identification, position, request and ATIS code. Wording can vary.
      </p>
      <p className="mt-5 text-sm"><strong>Ask your instructor</strong> {report.discuss}</p>
      <div className="mt-5 flex flex-wrap gap-3 text-sm">
        <button onClick={() => next(false)} className="min-h-11 cursor-pointer rounded-lg border border-border-strong px-4 hover:bg-surface-2">Try again</button>
        <button onClick={() => next(true)} className="min-h-11 cursor-pointer rounded-lg bg-accent-bright px-4 font-semibold text-bg hover:bg-[#ffcd68]">
          {index === reports.length - 1 ? "Back to report 1" : "Next report"}
        </button>
      </div>
    </section>
  );
}

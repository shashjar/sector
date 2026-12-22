import { useEffect, useRef, useState } from "react";
import { hit, shuffleMarkers, type Marker, type Point } from "@/lib/practice/panel";
import type { Photo } from "@/lib/practice/panelPhoto";
import { PhotoBoard } from "./PhotoBoard";
import { primary, secondary } from "./styles";

export function Recall({ photo, markers, study }: {
  photo: Photo;
  markers: Marker[];
  study: () => void;
}) {
  const board = useRef<HTMLButtonElement>(null);
  const proceed = useRef<HTMLButtonElement>(null);
  const stage = useRef<HTMLElement>(null);
  const [order, setOrder] = useState(() => shuffleMarkers(markers));
  const [index, setIndex] = useState(0);
  const [missed, setMissed] = useState<Marker[]>([]);
  const [answer, setAnswer] = useState<{ point?: Point; correct: boolean } | null>(null);
  const target = order[index];

  useEffect(() => {
    if (answer) proceed.current?.focus({ preventScroll: true });
    const section = stage.current;
    if (section && section.clientHeight < window.innerHeight) section.scrollIntoView({ block: "nearest" });
  }, [answer, index]);

  function restart(list: Marker[]) {
    setOrder(shuffleMarkers(list));
    setMissed([]);
    setIndex(0);
    setAnswer(null);
  }

  if (!target) {
    return (
      <section ref={stage} className="mx-auto my-6 max-w-md rounded-xl border border-border bg-surface p-5 sm:my-14 sm:p-7">
        <p className="label">Round complete</p>
        <h2 aria-live="polite" className="mt-3 text-2xl font-medium">Found {order.length - missed.length} of {order.length}</h2>
        {missed.length ? (
          <>
            <p className="mt-4 text-sm text-text-dim">Missed or revealed</p>
            <ul className="mt-2 list-inside list-disc text-sm leading-relaxed wrap-anywhere">
              {missed.map(marker => <li key={marker.label}>{marker.label}</li>)}
            </ul>
          </>
        ) : <p className="mt-3 text-sm text-text-dim">You located every target in this round.</p>}
        <div className="mt-6 flex flex-wrap gap-2">
          {missed.length > 0 && <button className={primary} onClick={() => restart(missed)}>Retry missed</button>}
          <button className={missed.length ? secondary : primary} onClick={() => restart(markers)}>Practice all</button>
          <button className={secondary} onClick={study}>Study panel</button>
        </div>
      </section>
    );
  }

  return (
    <section ref={stage} className="mx-auto max-w-[58rem] gap-x-4 [@media(max-height:440px)_and_(min-width:520px)]:grid [@media(max-height:440px)_and_(min-width:520px)]:grid-cols-[minmax(0,1fr)_14rem]">
      <div aria-live="polite" className="col-start-2 mb-3">
        <p className="label">Find on the panel · {index + 1} / {order.length}</p>
        <h2 className="mt-2 text-xl font-medium wrap-anywhere text-[#edf3f8] sm:text-2xl">{target.label}</h2>
      </div>
      <div className="row-span-2 row-start-1">
        <PhotoBoard key={`${index}-${!!answer}`} photo={photo} board={board}
          pick={answer ? undefined : point => setAnswer({ point, correct: hit(point, target, photo) })}
          ring={answer ? target : undefined} guess={answer?.point} />
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 self-start rounded-xl border border-border bg-surface p-3">
        {answer ? (
          <>
            <p role="status" className="min-w-36 flex-1 text-sm">
              <strong className="block font-medium text-accent-bright">
                {answer.correct ? "Found it" : answer.point ? "Outside the target" : "Target revealed"}
              </strong>
              <span className="text-text-dim">Amber circle · target{answer.point ? "   /   Blue dot · your answer" : ""}</span>
            </p>
            <button className={primary} ref={proceed} onClick={() => {
              if (!answer.correct) setMissed([...missed, target]);
              setIndex(index + 1);
              setAnswer(null);
              requestAnimationFrame(() => board.current?.focus({ preventScroll: true }));
            }}>{index + 1 === order.length ? "See results" : "Next target"}</button>
          </>
        ) : (
          <>
            <p className="min-w-36 flex-1 text-sm text-text-dim">Pick a point from memory. Revealed targets go into review.</p>
            <button className={secondary} onClick={() => setAnswer({ correct: false })}>Reveal target</button>
          </>
        )}
      </div>
    </section>
  );
}

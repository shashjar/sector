import { useLayoutEffect, useRef, useState } from "react";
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

  useLayoutEffect(() => {
    const section = stage.current;
    if (!section) return;
    const focus = !target ? section : answer ? proceed.current : board.current;
    focus?.focus({ preventScroll: true });
    // Tall rounds show the question and photo first, then the comparison and next action.
    const fits = section.clientHeight <= window.innerHeight;
    section.scrollIntoView({ block: fits ? "nearest" : answer ? "end" : "start" });
  }, [answer, target]);

  function restart(list: Marker[]) {
    setOrder(shuffleMarkers(list));
    setMissed([]);
    setIndex(0);
    setAnswer(null);
  }

  if (!target) {
    return (
      <section ref={stage} tabIndex={-1} className="mx-auto my-6 max-w-md scroll-mt-[8px] rounded-xl border border-border bg-surface p-[12px] @lg:p-5 @2xl:my-14 @2xl:p-7">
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

  const compact = "@max-[32rem]:min-h-[44px] @max-[32rem]:px-[10px] @max-[32rem]:py-[6px]";
  return (
    <section ref={stage} className="mx-auto max-w-[58rem] grid-rows-[auto_1fr] scroll-my-[8px] gap-x-[12px] [@container(height<=440px)_and_(width>=520px)]:grid [@container(height<=440px)_and_(width>=520px)]:grid-cols-[minmax(0,1fr)_min(14rem,40%)]">
      <div aria-live="polite" className="col-start-2 mb-[8px]">
        <p className="label">Find<span className="@max-[32rem]:sr-only"> on the panel</span> · {index + 1} / {order.length}</p>
        <h2 className="mt-[6px] text-base leading-tight font-medium wrap-anywhere text-[#edf3f8] @lg:text-xl @2xl:text-2xl">{target.label}</h2>
      </div>
      <div className="row-span-2 row-start-1 min-w-0">
        <PhotoBoard key={`${index}-${!!answer}`} photo={photo} board={board}
          pick={answer ? undefined : point => setAnswer({ point, correct: hit(point, target, photo) })}
          ring={answer ? target : undefined} guess={answer?.point} />
      </div>
      <div className="mt-[8px] flex flex-wrap items-center justify-between gap-[8px] self-start rounded-xl border border-border bg-surface p-[8px] @lg:p-[12px]">
        {answer ? (
          <>
            <p role="status" className="min-w-0 text-sm leading-snug font-medium text-accent-bright">
              {answer.correct ? "Found it" : answer.point ? "Outside the target" : "Target revealed"}
            </p>
            <button className={`${primary} ${compact}`} ref={proceed} onClick={() => {
              if (!answer.correct) setMissed([...missed, target]);
              setIndex(index + 1);
              setAnswer(null);
            }}>{index + 1 === order.length ? "See results" : "Next target"}</button>
          </>
        ) : (
          <>
            <p className="min-w-0 flex-1 basis-36 text-sm text-text-dim">
              <span className="@max-[32rem]:sr-only">Pick a point from memory. </span>Revealed items go to review.
            </p>
            <button className={`${secondary} ${compact}`} onClick={() => setAnswer({ correct: false })}>Reveal target</button>
          </>
        )}
      </div>
    </section>
  );
}

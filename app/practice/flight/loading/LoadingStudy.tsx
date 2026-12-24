"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { startSheet, type Study } from "@/lib/practice/flight/loading/study";
import { Estimate } from "./Estimate";
import { Compare } from "./Compare";
import { Evidence } from "./Evidence";
import { link, muted, secondary } from "./shared";

function caption({ page, bag }: Study) {
  if (page === "evidence") return "Check the records";
  if (page === "compare") return "Compare your estimates";
  return bag === 8 ? "Load at West ramp" : "Another 20 kg aft";
}

// No data flows to or from the flight. Returning to the same brief keeps
// this local draft. Leaving that phase disposes the entire paper study.
export function LoadingStudy() {
  const [study, set] = useState<Study>(() => startSheet());
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const scroll = useRef<HTMLDivElement>(null);

  function enter() {
    if (!dialog.current?.open) return;
    if (scroll.current) scroll.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }
  useLayoutEffect(enter, [study.page, study.bag]);

  return (
    <>
      <button type="button" aria-haspopup="dialog" className={link + " justify-self-start"}
        onClick={() => { dialog.current?.showModal(); enter(); }}>
        Loading and fuel · Paper exercise
      </button>
      <dialog ref={dialog} aria-label="Loading and fuel" className="fixed inset-0 h-dvh max-h-none w-full max-w-none bg-bg text-text transition-none">
        <div className="@container flex h-full flex-col wrap-anywhere transition-none">
          <header className="shrink-0 border-b border-border bg-surface">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-[8px] px-[12px] py-[6px] @min-[28rem]:px-5">
              <div className="text-xs @min-[22rem]:text-sm"><strong className="text-accent-bright">Simulation · P1</strong>
                <span className="hidden text-text-dim @min-[28rem]:inline"> · Fictional paper exercise</span>
              </div>
              <button type="button" aria-label="Back to brief" className={secondary} onClick={() => dialog.current?.close()}>
                Back<span className="hidden @min-[22rem]:inline">to brief</span>
              </button>
            </div>
          </header>
          <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto transition-none">
            <div className="mx-auto max-w-5xl space-y-[16px] px-[12px] pt-[16px] pb-10 @min-[28rem]:px-5">
              <div>
                <p className="mb-1 font-mono text-xs text-[#a8f4fb]">Paper {study.bag === 8 ? "A" : "B"} · {study.bag} kg bag</p>
                <h1 ref={heading} tabIndex={-1} className="text-lg font-semibold leading-tight tracking-tight text-white outline-none! @min-[18rem]:text-2xl @min-[28rem]:text-3xl">
                  {caption(study)}
                </h1>
                <p className={muted + " mt-1 @max-[18rem]:text-xs"}>These paper figures never change your flight.</p>
              </div>
              {study.page === "estimate" ? <Estimate sheet={study} set={set} />
                : study.page === "compare" ? <Compare sheet={study} set={set} />
                : <Evidence back={() => set({ ...study, page: "compare" })} />}
              <p className="border-t border-border pt-3 text-xs leading-relaxed text-text-dim">
                Sector · Fictional sheet P1, edition 1. Instructor review pending. Your entries clear when you leave the briefing step.
              </p>
            </div>
          </div>
        </div>
      </dialog>
    </>
  );
}

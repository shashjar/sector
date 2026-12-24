import { plans, notice } from "@/lib/practice/flight/preflight/lesson";
import { Notes, type Study } from "../preflight/Decision";

export function LandingBrief({ study }: { study: Study }) {
  const { decision } = study;
  return (
    <details className="text-sm">
      <summary className="min-h-[44px] cursor-pointer py-3 text-[#acf2ff]">Your preflight decision · {plans[decision.plan]}</summary>
      <div className="space-y-3 rounded-md border border-border p-3">
        <p className="font-mono text-xs text-text-dim">{notice.revised.id} · {notice.revised.time} · Cold study only</p>
        <p>{notice.revised.text}</p>
        <p className="whitespace-pre-wrap">{decision.reason}</p>
        <Notes notes={decision.notes} />
        <p className="text-text-dim">{study.limitation}</p>
      </div>
    </details>
  );
}

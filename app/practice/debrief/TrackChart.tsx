import { useMemo, type MouseEvent } from "react";
import { height, nearestPixel, trackPlot, width } from "@/lib/practice/trackPlot";
import type { Leg, Sample, Track } from "@/lib/practice/debrief";

interface Props {
  samples: Sample[];
  track: Track;
  legs: Leg[];
  index: number;
  annotated: number[];
  choose: (index: number) => void;
}

export function TrackChart({ samples, track, legs, index, annotated, choose }: Props) {
  const plot = useMemo(() => trackPlot(samples, track, legs), [samples, track, legs]);
  if (!plot) return <p role="status" className="p-4 text-sm">This route spans opposite sides of the globe. Select a point below to review the recording.</p>;
  const { pixels, path, plan, checkpoints, gaps } = plot;
  const active = pixels[index];
  function pick(event: MouseEvent<SVGSVGElement>) {
    const svg = event.currentTarget;
    const transform = svg.getScreenCTM();
    if (!transform) return;
    const location = svg.createSVGPoint();
    location.x = event.clientX;
    location.y = event.clientY;
    choose(nearestPixel(pixels, location.matrixTransform(transform.inverse())));
  }
  return (
    <figure>
      <svg className="w-full cursor-crosshair bg-[#0a1119]" role="img"
        aria-label={`Flight sketch with ${samples.length} samples, ${track.gaps.length} gap${track.gaps.length === 1 ? "" : "s"} and ${legs.length} planned leg${legs.length === 1 ? "" : "s"}. Use the slider below to review each sample.`}
        viewBox={`0 0 ${width} ${height}`} onClick={pick}>
        <defs>
          <pattern id="sketch-grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" stroke="#1a2837" fill="none" strokeWidth="1.5" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sketch-grid)" />
        <path d="M20 8L13 28 20 24 27 28Z" fill="#93a9bb" />
        <text x={20} y={46} textAnchor="middle" fontSize={15} fill="#bdcddb">N</text>
        <g fill="none" strokeLinejoin="round">
          <path d={path} stroke="#5ee2e9" strokeWidth="4" strokeLinecap="round" />
          <path d={plan} stroke="#ffc457" strokeWidth="3" strokeDasharray="9 7" />
          {checkpoints.map(({ x, y }, i) => (
            <rect key={i} x={x - 5} y={y - 5} width="10" height="10" fill="#0a1119" stroke="#ffc457" strokeWidth="3" />
          ))}
          <path d={gaps} fill="#0a1119" stroke="#ffa8a5" strokeWidth="3" />
          {annotated.map((i) => (
            <circle key={i} cx={pixels[i].x} cy={pixels[i].y} r="7" fill="#0a1119" stroke="#e4bafb" strokeWidth="3" />
          ))}
          <circle cx={active.x} cy={active.y} r="14" stroke="#fff" strokeWidth="3" />
          <circle cx={active.x} cy={active.y} r="5" fill="white" stroke="#0a1119" strokeWidth="2" />
        </g>
      </svg>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-2 border-y border-border px-4 py-3 text-xs">
        <span className="flex items-center gap-2"><span className="w-5 border-t-2 border-[#5ee2e9]" />Track</span>
        {legs.length > 0 && <span className="flex items-center gap-2"><span className="w-5 border-t-2 border-dashed border-[#ffc457]" />Plan</span>}
        {gaps && <span className="flex items-center gap-2"><span className="size-2.5 rotate-45 border-2 border-[#ffa8a5]" />After gap</span>}
        {!!annotated.length && <span className="flex items-center gap-2"><span className="size-3 rounded-full border-2 border-[#e4bafb]" />Note</span>}
        <span className="ml-auto text-text-dim">North up at start</span>
      </figcaption>
    </figure>
  );
}
